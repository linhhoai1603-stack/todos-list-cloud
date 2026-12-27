use crate::{
    auth::Account,
    handlers::{body, ApiError as Error},
    identity::{client, config},
    models::valid_title,
    teams::{Scope, Tx},
    AppState,
};
use axum::{
    extract::{rejection::JsonRejection, Path, State},
    Json,
};
use chrono::{Duration, NaiveDate, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;
type Input<T> = Result<Json<T>, JsonRejection>;
type Reply = Result<Json<Value>, Error>;

pub async fn signal(tx: &mut Tx<'_>, id: Uuid) -> Result<(), Error> {
    sqlx::query("SELECT pg_notify('daylist',$1)")
        .bind(id.to_string())
        .execute(&mut **tx)
        .await?;
    Ok(())
}

async fn notify_room(tx: &mut Tx<'_>, owner: Uuid, room: Option<Uuid>) -> Result<(), Error> {
    signal(tx, owner).await?;
    if let Some(room) = room {
        sqlx::query("SELECT pg_notify('daylist',account::text) FROM members WHERE workspace=$1")
            .bind(room)
            .execute(&mut **tx)
            .await?;
    }
    Ok(())
}

// The database clock is authoritative. An elapsed session becomes a single permanent tree.
async fn settle(tx: &mut Tx<'_>, user: Uuid) -> Result<(), Error> {
    let room: Option<Option<Uuid>> = sqlx::query_scalar(
        "UPDATE focus_sessions SET finished_at=ends_at
        WHERE owner=$1 AND finished_at IS NULL AND ends_at<=now() RETURNING room",
    )
    .bind(user)
    .fetch_optional(&mut **tx)
    .await?;
    if let Some(room) = room {
        notify_room(tx, user, room).await?;
    }
    Ok(())
}

pub async fn overview(user: Account, State(state): State<AppState>) -> Reply {
    let mut tx = state.db.begin().await?;
    settle(&mut tx, user.id).await?;
    let data:Value=sqlx::query_scalar(
    "SELECT jsonb_build_object(
      'now', now(), 'home',home, 'water',(SELECT count(*) FROM watering WHERE recipient=$1),
      'active',(SELECT jsonb_build_object('id',id,'minutes',minutes,'task',task,'room',room,'end',ends_at,'paused',paused_ms)
        FROM focus_sessions WHERE owner=$1 AND finished_at IS NULL),
      'trees',(SELECT count(*) FROM focus_sessions WHERE owner=$1 AND finished_at IS NOT NULL),
      'forest', ARRAY(SELECT jsonb_build_object('at',finished_at,'minutes',minutes) FROM focus_sessions
        WHERE owner=$1 AND finished_at>=now()-interval '370 days' ORDER BY finished_at DESC),
      'flowers',ARRAY(SELECT earned_at FROM garden_blooms WHERE recipient=$1 AND earned_at>=now()-interval '370 days'),
      'habits',ARRAY(SELECT jsonb_build_object('id',h.id,'title',h.title,'archived',h.archived,
       'checks',ARRAY(SELECT day FROM habit_checks WHERE habit=h.id AND day>=current_date-370 ORDER BY day))
       FROM habits h WHERE h.owner=$1 ORDER BY created_at),
      'friends',ARRAY(SELECT jsonb_build_object('id',a.id,'username',a.username,
         'status',CASE WHEN f.accepted THEN 'friend' WHEN f.sender=$1 THEN 'sent' ELSE 'incoming' END,
         'watered',EXISTS(SELECT FROM watering w WHERE w.sender=$1 AND w.recipient=a.id AND w.day=(now() AT TIME ZONE 'UTC')::date))
        FROM friendships f JOIN accounts a ON a.id=CASE WHEN sender=$1 THEN recipient ELSE sender END
        WHERE sender=$1 OR recipient=$1 ORDER BY a.username)
    ) FROM accounts WHERE id=$1").bind(user.id).fetch_one(&mut *tx).await?;
    tx.commit().await?;
    Ok(Json(data))
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "snake_case", deny_unknown_fields)]
pub enum Timer {
    Start {
        minutes: i32,
        task: Option<Uuid>,
        room: Option<Uuid>,
    },
    Pause {
        id: Uuid,
    },
    Resume {
        id: Uuid,
    },
    Cancel {
        id: Uuid,
    },
}
pub async fn timer(user: Account, State(state): State<AppState>, input: Input<Timer>) -> Reply {
    let mut tx = state.db.begin().await?;
    sqlx::query("SELECT id FROM accounts WHERE id=$1 FOR UPDATE")
        .bind(user.id)
        .execute(&mut *tx)
        .await?;
    settle(&mut tx, user.id).await?;
    let room = match body(input)? {
        Timer::Start {
            minutes,
            task,
            room,
        } => {
            if !matches!(minutes, 15 | 25 | 45 | 60) {
                return Err(Error::BadInput("Thời lượng không hợp lệ."));
            }
            if room.is_some() {
                (Scope { workspace: room }).role(&mut tx, user.id).await?;
            }
            if let Some(task) = task {
                let ok:bool=sqlx::query_scalar("SELECT EXISTS(SELECT FROM todos t WHERE id=$1 AND NOT completed AND deleted_at IS NULL
                AND ((workspace IS NULL AND account_id=$2) OR EXISTS (SELECT FROM members m WHERE m.workspace=t.workspace AND m.account=$2)))")
                .bind(task).bind(user.id).fetch_one(&mut *tx).await?;
                if !ok {
                    return Err(Error::Forbidden);
                }
            }
            let res = sqlx::query(
                "INSERT INTO focus_sessions(owner,task,room,minutes,ends_at)
              VALUES($1,$2,$3,$4,now()+make_interval(mins=>$4)) ON CONFLICT DO NOTHING",
            )
            .bind(user.id)
            .bind(task)
            .bind(room)
            .bind(minutes)
            .execute(&mut *tx)
            .await?;
            if res.rows_affected() == 0 {
                return Err(Error::BadInput("Bạn đã có phiên tập trung."));
            }
            room
        }
        command => {
            let (id,sql)=match command{
             Timer::Pause{id}=>(id,"UPDATE focus_sessions SET paused_ms=ceil(extract(epoch FROM ends_at-now())*1000)::int,ends_at=NULL WHERE id=$1 AND owner=$2 AND finished_at IS NULL AND ends_at>now() RETURNING room"),
             Timer::Resume{id}=>(id,"UPDATE focus_sessions SET ends_at=now()+paused_ms*interval '1 millisecond',paused_ms=NULL WHERE id=$1 AND owner=$2 AND paused_ms IS NOT NULL RETURNING room"),
             Timer::Cancel{id}=>(id,"DELETE FROM focus_sessions WHERE id=$1 AND owner=$2 AND finished_at IS NULL RETURNING room"),
             Timer::Start{..}=>unreachable!()
            };
            let r: Option<Option<Uuid>> = sqlx::query_scalar(sql)
                .bind(id)
                .bind(user.id)
                .fetch_optional(&mut *tx)
                .await?;
            if r.is_none() {
                tx.commit().await?;
                return Err(Error::BadInput("Phiên đã thay đổi. Hãy tải lại."));
            }
            r.flatten()
        }
    };
    notify_room(&mut tx, user.id, room).await?;
    tx.commit().await?;
    Ok(Json(json!(true)))
}

pub async fn room(user: Account, State(state): State<AppState>, Path(id): Path<Uuid>) -> Reply {
    let mut tx = state.db.begin().await?;
    (Scope {
        workspace: Some(id),
    })
    .role(&mut tx, user.id)
    .await?;
    let data:Value=sqlx::query_scalar("SELECT jsonb_build_object('name',companion,
      'trees',(SELECT count(*) FROM focus_sessions WHERE room=$1 AND ends_at<=now()),
      'flowers',(SELECT count(*) FROM garden_blooms b JOIN todos t ON t.id=b.task WHERE t.workspace=$1 AND recipient IS NOT NULL),
      'people',ARRAY(SELECT jsonb_build_object('username',a.username,'end',s.ends_at,'minutes',s.minutes)
        FROM focus_sessions s JOIN members m ON m.account=s.owner AND s.room=m.workspace JOIN accounts a ON a.id=m.account
        WHERE s.room=$1 AND (s.ends_at>now() OR paused_ms IS NOT NULL) ORDER BY a.username))
      FROM workspaces WHERE id=$1").bind(id).fetch_one(&mut *tx).await?;
    tx.commit().await?;
    Ok(Json(data))
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "snake_case", deny_unknown_fields)]
pub enum Change {
    Decorate {
        home: Vec<String>,
    },
    Rename {
        room: Uuid,
        name: String,
    },
    AddHabit {
        title: String,
    },
    Archive {
        id: Uuid,
        archived: bool,
    },
    Check {
        id: Uuid,
        day: NaiveDate,
        done: bool,
        offset: i32,
    },
    Invite {
        username: String,
    },
    Accept {
        id: Uuid,
    },
    Remove {
        id: Uuid,
    },
    Water {
        id: Uuid,
    },
}

fn clean(text: &str, limit: usize) -> Result<&str, Error> {
    let t = text.trim();
    if t.is_empty() || t.chars().count() > limit || t.chars().any(char::is_control) {
        return Err(Error::BadInput("Tên không hợp lệ."));
    }
    Ok(t)
}

pub async fn change(user: Account, State(state): State<AppState>, input: Input<Change>) -> Reply {
    let mut tx = state.db.begin().await?;
    let me = user.id;
    match body(input)? {
        Change::Decorate { home } => {
            let total: i64 =
                sqlx::query_scalar("SELECT count(*) FROM garden_blooms WHERE recipient=$1")
                    .bind(me)
                    .fetch_one(&mut *tx)
                    .await?;
            let catalog = [
                ("rug", 0),
                ("plant", 0),
                ("lamp", 1),
                ("shelf", 3),
                ("sofa", 5),
                ("stars", 10),
            ];
            if home.len() > catalog.len()
                || home
                    .iter()
                    .any(|s| !catalog.iter().any(|&(item, n)| s == item && total >= n))
            {
                return Err(Error::BadInput("Đồ trang trí chưa mở khóa."));
            }
            sqlx::query("UPDATE accounts SET home=$1 WHERE id=$2")
                .bind(home)
                .bind(me)
                .execute(&mut *tx)
                .await?;
        }
        Change::Rename { room, name } => {
            if (Scope {
                workspace: Some(room),
            })
            .role(&mut tx, me)
            .await?
                != "admin"
            {
                return Err(Error::Forbidden);
            }
            sqlx::query("UPDATE workspaces SET companion=$1 WHERE id=$2")
                .bind(clean(&name, 20)?)
                .bind(room)
                .execute(&mut *tx)
                .await?;
            notify_room(&mut tx, me, Some(room)).await?;
        }
        Change::AddHabit { title } => {
            sqlx::query("INSERT INTO habits(owner,title) VALUES($1,$2)")
                .bind(me)
                .bind(clean(&title, 64)?)
                .execute(&mut *tx)
                .await?;
        }
        Change::Archive { id, archived } => {
            if sqlx::query("UPDATE habits SET archived=$1 WHERE id=$2 AND owner=$3")
                .bind(archived)
                .bind(id)
                .bind(me)
                .execute(&mut *tx)
                .await?
                .rows_affected()
                == 0
            {
                return Err(Error::NotFound);
            }
        }
        Change::Check {
            id,
            day,
            done,
            offset,
        } => {
            if !(-720..=840).contains(&offset) {
                return Err(Error::BadInput("Múi giờ không hợp lệ."));
            }
            let today = (Utc::now() + Duration::minutes(offset.into())).date_naive();
            if day > today || day < today - Duration::days(6) {
                return Err(Error::BadInput("Chỉ ghi nhận 7 ngày gần đây."));
            }
            sqlx::query(
                "SELECT id FROM habits WHERE owner=$1 AND id=$2 AND NOT archived FOR SHARE",
            )
            .bind(me)
            .bind(id)
            .fetch_optional(&mut *tx)
            .await?
            .ok_or(Error::NotFound)?;
            let sql = if done {
                "INSERT INTO habit_checks(habit,day) VALUES($1,$2) ON CONFLICT DO NOTHING"
            } else {
                "DELETE FROM habit_checks WHERE habit=$1 AND day=$2"
            };
            sqlx::query(sql)
                .bind(id)
                .bind(day)
                .execute(&mut *tx)
                .await?;
        }
        Change::Invite { username } => {
            let who: Uuid =
                sqlx::query_scalar("SELECT id FROM accounts WHERE username=$1 AND id<>$2")
                    .bind(clean(&username, 32)?.to_ascii_lowercase())
                    .bind(me)
                    .fetch_optional(&mut *tx)
                    .await?
                    .ok_or(Error::BadInput("Không tìm thấy người bạn này."))?;
            sqlx::query(
                "INSERT INTO friendships(sender,recipient) VALUES($1,$2) ON CONFLICT DO NOTHING",
            )
            .bind(me)
            .bind(who)
            .execute(&mut *tx)
            .await?;
            signal(&mut tx, who).await?;
        }
        cmd => {
            let(id,sql)=match cmd{
            Change::Accept{id}=>(id,"UPDATE friendships SET accepted=true WHERE recipient=$1 AND sender=$2 AND NOT accepted"),
            Change::Remove{id}=>(id,"DELETE FROM friendships WHERE (recipient=$1 AND sender=$2) OR (sender=$1 AND recipient=$2)"),
            Change::Water{id}=>(id,"INSERT INTO watering(sender,recipient) SELECT $1,$2 WHERE EXISTS (SELECT FROM friendships WHERE accepted AND ((sender=$1 AND recipient=$2) OR (sender=$2 AND recipient=$1))) ON CONFLICT DO NOTHING"),
            _=>unreachable!()
        };
            if sqlx::query(sql)
                .bind(me)
                .bind(id)
                .execute(&mut *tx)
                .await?
                .rows_affected()
                == 0
            {
                return Err(Error::Forbidden);
            }
            signal(&mut tx, id).await?;
        }
    }
    signal(&mut tx, me).await?;
    tx.commit().await?;
    Ok(Json(json!(true)))
}
pub async fn visit(user: Account, State(state): State<AppState>, Path(id): Path<Uuid>) -> Reply {
    let garden: Value = sqlx::query_scalar(
        "SELECT jsonb_build_object('name',pet_name,'pet',pet_kind,'item',pet_item,'home',home,
        'total',(SELECT count(*) FROM garden_blooms WHERE recipient=$2))
        FROM accounts WHERE id=$2 AND EXISTS(SELECT FROM friendships WHERE accepted AND
        ((sender=$1 AND recipient=$2) OR (sender=$2 AND recipient=$1)))",
    )
    .bind(user.id)
    .bind(id)
    .fetch_optional(&state.db)
    .await?
    .ok_or(Error::Forbidden)?;
    Ok(Json(garden))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Draft {
    owner: Uuid,
    receipt: Uuid,
    title: String,
}
pub async fn offline(user: Account, State(state): State<AppState>, input: Input<Draft>) -> Reply {
    let d = body(input)?;
    if user.id != d.owner {
        return Err(Error::Forbidden);
    }
    let title = valid_title(&d.title).ok_or(Error::BadInput("Tên công việc không hợp lệ."))?;
    let mut tx = state.db.begin().await?;
    if sqlx::query(
        "INSERT INTO offline_receipts(owner,receipt) VALUES($1,$2) ON CONFLICT DO NOTHING",
    )
    .bind(user.id)
    .bind(d.receipt)
    .execute(&mut *tx)
    .await?
    .rows_affected()
        > 0
    {
        sqlx::query("INSERT INTO todos(account_id,title) VALUES($1,$2)")
            .bind(user.id)
            .bind(title)
            .execute(&mut *tx)
            .await?;
        (Scope { workspace: None })
            .log(&mut tx, user.id, "Thêm việc", title)
            .await?;
    }
    tx.commit().await?;
    crate::cache::invalidate(state.redis, user.id).await;
    Ok(Json(json!(true)))
}

pub fn ai_ready() -> bool {
    ["PLANNER_AI_URL", "PLANNER_AI_KEY", "PLANNER_AI_MODEL"]
        .iter()
        .all(|key| config(key).is_some())
}
#[derive(Deserialize)]
pub struct Goal {
    goal: String,
    english: bool,
}
pub async fn suggest(_user: Account, input: Input<Goal>) -> Reply {
    let data = body(input)?;
    if !ai_ready() {
        return Err(Error::Integration);
    }
    let goal = clean(&data.goal, 500)?;
    let url = config("PLANNER_AI_URL").ok_or(Error::Integration)?;
    if !url.starts_with("https://") {
        return Err(Error::Integration);
    }
    let lang = if data.english {
        "English"
    } else {
        "Vietnamese"
    };
    let result:Value=client()?.post(url).bearer_auth(config("PLANNER_AI_KEY").ok_or(Error::Integration)?)
      .json(&json!({"model":config("PLANNER_AI_MODEL"),"max_tokens":500,"messages":[
        {"role":"system","content":format!("Propose 3 to 7 concrete actions in {lang} to achieve this goal. Return only a JSON array of short strings.")},
        {"role":"user","content":goal}]})).send().await.and_then(|r|r.error_for_status()).map_err(|_|Error::Integration)?
      .json().await.map_err(|_|Error::Integration)?;
    let steps: Vec<String> = serde_json::from_str(
        result["choices"][0]["message"]["content"]
            .as_str()
            .ok_or(Error::Integration)?,
    )
    .map_err(|_| Error::Integration)?;
    if steps.is_empty() || steps.len() > 7 || steps.iter().any(|s| valid_title(s).is_none()) {
        return Err(Error::Integration);
    }
    Ok(Json(json!(steps)))
}
