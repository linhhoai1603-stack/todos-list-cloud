use crate::{auth::Account, handlers::ApiError as Error, AppState};
use axum::{
    extract::{Path, Query, State},
    Json,
};
use serde::Deserialize;
use serde_json::Value;
use sqlx::{Postgres, Transaction};
use uuid::Uuid;
pub type Tx<'a> = Transaction<'a, Postgres>;

#[derive(Deserialize, Clone, Copy)]
pub struct Scope {
    pub workspace: Option<Uuid>,
}
impl Scope {
    pub async fn role(&self, tx: &mut Tx<'_>, user: Uuid) -> Result<String, Error> {
        let Some(id) = self.workspace else {
            return Ok("admin".into());
        };
        sqlx::query_scalar("SELECT role FROM members WHERE workspace=$1 AND account=$2 FOR SHARE")
            .bind(id)
            .bind(user)
            .fetch_optional(&mut **tx)
            .await?
            .ok_or(Error::Forbidden)
    }
    pub async fn log(
        &self,
        tx: &mut Tx<'_>,
        user: Uuid,
        action: &str,
        detail: &str,
    ) -> Result<(), Error> {
        sqlx::query("INSERT INTO activity(actor,workspace,action,detail) VALUES($1,$2,$3,$4)")
            .bind(user)
            .bind(self.workspace)
            .bind(action)
            .bind(detail)
            .execute(&mut **tx)
            .await?;
        Ok(())
    }
}

pub async fn list(user: Account, State(state): State<AppState>) -> Result<Json<Vec<Value>>, Error> {
    Ok(Json(
        sqlx::query_scalar(
            "SELECT jsonb_build_object('id',w.id,'name',w.name,'role',m.role)
    FROM workspaces w JOIN members m ON m.workspace=w.id WHERE m.account=$1 ORDER BY w.name",
        )
        .bind(user.id)
        .fetch_all(&state.db)
        .await?,
    ))
}
#[derive(Deserialize)]
pub struct Name {
    name: String,
}
pub async fn create(
    user: Account,
    State(state): State<AppState>,
    Json(data): Json<Name>,
) -> Result<Json<Uuid>, Error> {
    let name = data.name.trim();
    if name.is_empty() || name.chars().count() > 64 {
        return Err(Error::BadInput("Tên nhóm cần 1–64 ký tự."));
    }
    let mut tx = state.db.begin().await?;
    let id = sqlx::query_scalar("INSERT INTO workspaces(name) VALUES($1) RETURNING id")
        .bind(name)
        .fetch_one(&mut *tx)
        .await?;
    sqlx::query("INSERT INTO members VALUES($1,$2,'admin')")
        .bind(id)
        .bind(user.id)
        .execute(&mut *tx)
        .await?;
    Scope {
        workspace: Some(id),
    }
    .log(&mut tx, user.id, "Tạo nhóm", name)
    .await?;
    tx.commit().await?;
    Ok(Json(id))
}
pub async fn people(
    user: Account,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<Vec<Value>>, Error> {
    let mut tx = state.db.begin().await?;
    Scope {
        workspace: Some(id),
    }
    .role(&mut tx, user.id)
    .await?;
    let rows = sqlx::query_scalar(
        "SELECT jsonb_build_object('id',account,'username',username,'role',role)
    FROM members JOIN accounts ON account=accounts.id WHERE workspace=$1 ORDER BY role,username",
    )
    .bind(id)
    .fetch_all(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(Json(rows))
}
#[derive(Deserialize)]
pub struct Member {
    username: String,
    role: String,
}
pub async fn change(
    user: Account,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(data): Json<Member>,
) -> Result<Json<bool>, Error> {
    let mut tx = state.db.begin().await?;
    let scope = Scope {
        workspace: Some(id),
    };
    if scope.role(&mut tx, user.id).await? != "admin" {
        return Err(Error::Forbidden);
    }
    let username = data.username.trim().to_ascii_lowercase();
    let who: Uuid = sqlx::query_scalar("SELECT id FROM accounts WHERE username=$1")
        .bind(&username)
        .fetch_optional(&mut *tx)
        .await?
        .ok_or(Error::BadInput("Không tìm thấy tên đăng nhập này."))?;
    if who == user.id {
        return Err(Error::Forbidden);
    }
    match data.role.as_str() {
        "remove" => {
            sqlx::query("DELETE FROM members WHERE workspace=$1 AND account=$2")
                .bind(id)
                .bind(who)
                .execute(&mut *tx)
                .await?;
            sqlx::query("UPDATE todos SET assignee=NULL WHERE workspace=$1 AND assignee=$2")
                .bind(id)
                .bind(who)
                .execute(&mut *tx)
                .await?;
            // A member leaving a room keeps their timer, now private.
            sqlx::query(
                "UPDATE focus_sessions SET room=NULL WHERE room=$1 AND owner=$2
                 AND finished_at IS NULL AND (ends_at IS NULL OR ends_at>now())",
            )
            .bind(id)
            .bind(who)
            .execute(&mut *tx)
            .await?;
        }
        "member" | "manager" => {
            sqlx::query("INSERT INTO members VALUES($1,$2,$3) ON CONFLICT(workspace,account) DO UPDATE SET role=EXCLUDED.role")
            .bind(id).bind(who).bind(&data.role).execute(&mut *tx).await?;
        }
        _ => return Err(Error::BadInput("Vai trò không hợp lệ.")),
    }
    scope
        .log(
            &mut tx,
            user.id,
            "Cập nhật thành viên",
            &format!("{} · {}", username, data.role),
        )
        .await?;
    tx.commit().await?;
    Ok(Json(true))
}
pub async fn history(
    user: Account,
    State(state): State<AppState>,
    Query(scope): Query<Scope>,
) -> Result<Json<Vec<Value>>, Error> {
    let mut tx = state.db.begin().await?;
    scope.role(&mut tx, user.id).await?;
    let items=sqlx::query_scalar("SELECT jsonb_build_object('id',a.id,'actor',u.username,'action',a.action,'detail',a.detail,'at',a.created_at)
        FROM activity a JOIN accounts u ON u.id=a.actor WHERE (workspace=$1 OR ($1 IS NULL AND workspace IS NULL AND actor=$2))
        ORDER BY a.id DESC LIMIT 100").bind(scope.workspace).bind(user.id).fetch_all(&mut *tx).await?;
    tx.commit().await?;
    Ok(Json(items))
}
