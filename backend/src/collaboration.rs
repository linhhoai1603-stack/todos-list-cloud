use crate::{
    auth::{session_key, Account},
    cache,
    handlers::{locked, ApiError as Error},
    teams::Scope,
    AppState,
};
use axum::{
    extract::{
        ws::{Message, WebSocketUpgrade},
        Path, Query, State,
    },
    http::HeaderMap,
    response::Response,
    Json,
};
use serde::Deserialize;
use serde_json::Value;
use std::time::Duration;
use uuid::Uuid;

type Rows = Result<Json<Vec<Value>>, Error>;

pub async fn agenda(account: Account, State(state): State<AppState>) -> Rows {
    Ok(Json(sqlx::query_scalar(
        "SELECT jsonb_build_object('id',t.id,'title',t.title,'due_at',due_at,'workspace',t.workspace,'name',w.name,'priority',priority)
        FROM todos t LEFT JOIN workspaces w ON w.id=t.workspace
        WHERE t.deleted_at IS NULL AND NOT completed AND due_at IS NOT NULL
        AND ((t.workspace IS NULL AND account_id=$1) OR
        (assignee=$1 AND EXISTS(SELECT 1 FROM members m WHERE m.workspace=t.workspace AND m.account=$1)))
        ORDER BY due_at,t.id")
        .bind(account.id).fetch_all(&state.db).await?))
}

pub async fn trash(
    account: Account,
    State(state): State<AppState>,
    Query(scope): Query<Scope>,
) -> Rows {
    let mut tx = state.db.begin().await?;
    if scope.role(&mut tx, account.id).await? == "member" {
        return Err(Error::Forbidden);
    }
    let items=sqlx::query_scalar("SELECT jsonb_build_object('id',id,'title',title,'expires',deleted_at+interval '30 days')
        FROM todos WHERE deleted_at > NOW()-interval '30 days'
        AND (workspace=$1 OR ($1 IS NULL AND workspace IS NULL AND account_id=$2)) ORDER BY deleted_at DESC")
        .bind(scope.workspace).bind(account.id).fetch_all(&mut *tx).await?;
    tx.commit().await?;
    Ok(Json(items))
}

pub async fn restore(
    account: Account,
    State(state): State<AppState>,
    Query(scope): Query<Scope>,
    Path(id): Path<Uuid>,
) -> Result<Json<bool>, Error> {
    let mut tx = state.db.begin().await?;
    if scope.role(&mut tx, account.id).await? == "member" {
        return Err(Error::Forbidden);
    }
    let name: String = sqlx::query_scalar(
        "UPDATE todos SET deleted_at=NULL WHERE id=$1 AND deleted_at>NOW()-interval '30 days'
        AND (workspace=$2 OR ($2 IS NULL AND workspace IS NULL AND account_id=$3)) RETURNING title",
    )
    .bind(id)
    .bind(scope.workspace)
    .bind(account.id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(Error::NotFound)?;
    scope.log(&mut tx, account.id, "Khôi phục", &name).await?;
    tx.commit().await?;
    if scope.workspace.is_none() {
        cache::invalidate(state.redis, account.id).await
    }
    Ok(Json(true))
}

pub async fn comments(
    account: Account,
    State(state): State<AppState>,
    Query(scope): Query<Scope>,
    Path(id): Path<String>,
) -> Rows {
    let mut tx = state.db.begin().await?;
    scope.role(&mut tx, account.id).await?;
    let task = locked(&mut tx, scope, account.id, &id).await?;
    let mut rows=sqlx::query_scalar("SELECT jsonb_build_object('id',c.id,'at',c.created_at,'body',body,'author',username)
        FROM comments c JOIN accounts ON accounts.id=author WHERE task=$1 ORDER BY c.id DESC LIMIT 100")
        .bind(task.id).fetch_all(&mut *tx).await?;
    tx.commit().await?;
    rows.reverse();
    Ok(Json(rows))
}

#[derive(Deserialize)]
pub struct Comment {
    body: String,
}

pub async fn post(
    account: Account,
    State(state): State<AppState>,
    Query(scope): Query<Scope>,
    Path(id): Path<String>,
    Json(input): Json<Comment>,
) -> Result<Json<bool>, Error> {
    let text = input.body.trim();
    if text.is_empty() || text.chars().count() > 2000 || text.contains('\0') {
        return Err(Error::BadInput("Bình luận cần 1–2.000 ký tự."));
    }
    let mut tx = state.db.begin().await?;
    scope.role(&mut tx, account.id).await?;
    let task = locked(&mut tx, scope, account.id, &id).await?;
    let names: Vec<String> = text
        .split_whitespace()
        .filter_map(|word| word.strip_prefix('@'))
        .map(|s| {
            s.trim_end_matches([',', '!', '?', ':', ';', '.'])
                .to_ascii_lowercase()
        })
        .collect();
    sqlx::query("INSERT INTO comments(task,author,body) VALUES($1,$2,$3)")
        .bind(task.id)
        .bind(account.id)
        .bind(text)
        .execute(&mut *tx)
        .await?;
    sqlx::query(
        "INSERT INTO notifications(recipient,task,actor,reason)
        SELECT account,$1,$2,CASE WHEN username=ANY($3) THEN 'nhắc đến bạn' ELSE 'bình luận' END
        FROM members m JOIN accounts a ON a.id=m.account
        WHERE m.workspace=$4 AND account<>$2 AND (username=ANY($3) OR account=$5 OR account=$6)",
    )
    .bind(task.id)
    .bind(account.id)
    .bind(names)
    .bind(scope.workspace)
    .bind(task.assignee)
    .bind(task.account_id)
    .execute(&mut *tx)
    .await?;
    scope
        .log(&mut tx, account.id, "Bình luận", &task.title)
        .await?;
    tx.commit().await?;
    Ok(Json(true))
}

pub async fn inbox(account: Account, State(state): State<AppState>) -> Rows {
    Ok(Json(sqlx::query_scalar("SELECT jsonb_build_object('id',n.id,'title',t.title,'task',t.id,'workspace',t.workspace,
        'actor',username,'reason',reason,'seen',seen,'at',n.created_at)
        FROM notifications n JOIN todos t ON t.id=n.task JOIN accounts a ON a.id=n.actor
        JOIN members m ON m.account=n.recipient AND m.workspace=t.workspace
        WHERE recipient=$1 AND t.deleted_at IS NULL ORDER BY n.id DESC LIMIT 100")
        .bind(account.id).fetch_all(&state.db).await?))
}

pub async fn read(account: Account, State(state): State<AppState>) -> Result<Json<bool>, Error> {
    sqlx::query("UPDATE notifications SET seen=true WHERE recipient=$1 AND NOT seen")
        .bind(account.id)
        .execute(&state.db)
        .await?;
    sqlx::query("SELECT pg_notify('daylist',$1)")
        .bind(account.id.to_string())
        .execute(&state.db)
        .await?;
    Ok(Json(true))
}

pub async fn events(
    account: Account,
    State(state): State<AppState>,
    headers: HeaderMap,
    ws: WebSocketUpgrade,
) -> Result<Response, Error> {
    let origin = std::env::var("CORS_ORIGIN").map_err(|_| Error::Internal)?;
    if headers.get("origin").and_then(|h| h.to_str().ok()) != Some(&origin) {
        return Err(Error::Forbidden);
    }
    let key = session_key(&headers).ok_or(Error::Unauthorized)?;
    let mut changes = state.changes.subscribe();
    Ok(ws.max_message_size(1024).max_frame_size(1024).on_upgrade(move |mut socket|async move{
        let mut timer=tokio::time::interval(Duration::from_secs(15));
        loop {
            let refresh=tokio::select! {
                incoming=socket.recv()=>match incoming {
                    Some(Ok(Message::Pong(_) | Message::Ping(_)))=>continue,
                    _=>break,
                },
                message=changes.recv()=>match message {
                    Ok(Some(recipient)) if recipient!=account.id=>continue,
                    Err(tokio::sync::broadcast::error::RecvError::Closed)=>break,
                    _=>true
                },
                _=timer.tick()=>false,
            };
            let valid=sqlx::query_scalar::<_,bool>("SELECT EXISTS(SELECT 1 FROM sessions WHERE account_id=$1 AND token_hash=$2 AND expires_at>NOW())")
                .bind(account.id).bind(&key).fetch_one(&state.db).await;
            if !matches!(valid,Ok(true)){break}
            let frame=if refresh {Message::Text("refresh".into())}else{Message::Ping(Default::default())};
            if socket.send(frame).await.is_err(){break}
        }
    }))
}

pub async fn listen(state: AppState) {
    loop {
        if let Ok(mut listener) = sqlx::postgres::PgListener::connect_with(&state.db).await {
            if listener.listen("daylist").await.is_ok() {
                let _ = state.changes.send(None);
                while let Ok(Some(event)) = listener.try_recv().await {
                    if let Ok(id) = Uuid::parse_str(event.payload()) {
                        let _ = state.changes.send(Some(id));
                    }
                }
            }
        }
        tracing::warn!("Notification listener reconnecting");
        tokio::time::sleep(Duration::from_secs(3)).await;
    }
}

pub async fn cleanup(db: sqlx::PgPool) {
    loop {
        if sqlx::query("DELETE FROM todos WHERE deleted_at<=NOW()-interval '30 days'")
            .execute(&db)
            .await
            .is_err()
        {
            tracing::warn!("Trash cleanup failed");
        }
        tokio::time::sleep(Duration::from_secs(3600)).await;
    }
}
