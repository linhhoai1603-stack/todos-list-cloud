use redis::{
    aio::{ConnectionLike, MultiplexedConnection},
    cluster::ClusterClient,
    cluster_async::ClusterConnection,
    Client, RedisFuture, RedisResult,
};
use std::{future::Future, sync::Arc, time::Duration};
use tokio::{sync::Mutex, time::timeout};

use crate::models::Todo;

// The hash tag keeps both keys in the same Valkey Cluster slot.
fn keys(id: uuid::Uuid) -> [String; 2] {
    [
        format!("todos:{{{id}}}:list"),
        format!("todos:{{{id}}}:version"),
    ]
}
const TTL: u64 = 60;

pub enum Lookup {
    Hit(Vec<Todo>),
    Miss(u64),
    Unavailable,
}

enum Source {
    Single(Client),
    Cluster(ClusterClient),
}

#[derive(Clone)]
enum Connection {
    Single(MultiplexedConnection),
    Cluster(ClusterConnection),
}

impl ConnectionLike for Connection {
    fn req_packed_command<'a>(&'a mut self, cmd: &'a redis::Cmd) -> RedisFuture<'a, redis::Value> {
        match self {
            Self::Single(c) => c.req_packed_command(cmd),
            Self::Cluster(c) => c.req_packed_command(cmd),
        }
    }

    fn req_packed_commands<'a>(
        &'a mut self,
        cmd: &'a redis::Pipeline,
        offset: usize,
        count: usize,
    ) -> RedisFuture<'a, Vec<redis::Value>> {
        match self {
            Self::Single(c) => c.req_packed_commands(cmd, offset, count),
            Self::Cluster(c) => c.req_packed_commands(cmd, offset, count),
        }
    }

    fn get_db(&self) -> i64 {
        match self {
            Self::Single(c) => c.get_db(),
            Self::Cluster(c) => c.get_db(),
        }
    }
}

#[derive(Clone)]
pub struct Cache {
    source: Arc<Source>,
    current: Arc<Mutex<Option<Arc<Connection>>>>,
}

impl Cache {
    pub fn new(url: String, clustered: bool) -> RedisResult<Self> {
        let source = if clustered {
            Source::Cluster(ClusterClient::new(vec![url])?)
        } else {
            Source::Single(Client::open(url)?)
        };
        Ok(Self {
            source: Arc::new(source),
            current: Arc::default(),
        })
    }

    async fn connection(&self) -> RedisResult<Arc<Connection>> {
        // Only serialize connection establishment. Commands run concurrently.
        let mut slot = self.current.lock().await;
        if let Some(conn) = &*slot {
            return Ok(conn.clone());
        }
        let conn = Arc::new(match self.source.as_ref() {
            Source::Single(c) => Connection::Single(c.get_multiplexed_async_connection().await?),
            Source::Cluster(c) => Connection::Cluster(c.get_async_connection().await?),
        });
        *slot = Some(conn.clone());
        Ok(conn)
    }

    async fn run<T>(
        &self,
        command: impl AsyncFnOnce(&mut Connection) -> RedisResult<T>,
    ) -> Option<T> {
        let current = attempt(self.connection()).await?;
        let mut conn = current.as_ref().clone();
        let result = attempt(command(&mut conn)).await;
        if result.is_none() {
            // A late failure must never discard a newer connection.
            let mut slot = self.current.lock().await;
            if slot.as_ref().is_some_and(|c| Arc::ptr_eq(c, &current)) {
                *slot = None;
            }
        }
        result
    }

    pub async fn healthy(&self) -> bool {
        self.run(async |conn| redis::cmd("PING").query_async::<String>(conn).await)
            .await
            .as_deref()
            == Some("PONG")
    }
}

async fn attempt<T>(operation: impl Future<Output = RedisResult<T>>) -> Option<T> {
    match timeout(Duration::from_secs(1), operation).await {
        Ok(Ok(value)) => return Some(value),
        Ok(Err(error)) => tracing::warn!(%error, "Redis command failed"),
        Err(_) => tracing::warn!("Redis timeout"),
    }
    None
}

pub async fn lookup(redis: Cache, id: uuid::Uuid) -> Lookup {
    let result = redis
        .run(async |conn| {
            redis::cmd("MGET")
                .arg(keys(id).as_slice())
                .query_async::<(Option<Vec<u8>>, Option<u64>)>(conn)
                .await
        })
        .await;
    let Some((bytes, version)) = result else {
        return Lookup::Unavailable;
    };
    if let Some(bytes) = bytes {
        match serde_json::from_slice(&bytes) {
            Ok(items) => return Lookup::Hit(items),
            Err(error) => tracing::warn!(%error, "Invalid cached list"),
        }
    }
    Lookup::Miss(version.unwrap_or_default())
}

pub async fn fill(redis: Cache, id: uuid::Uuid, version: u64, items: &[Todo]) {
    // A concurrent write may have invalidated this snapshot during SELECT.
    let script = r#"
        if (redis.call('GET', KEYS[2]) or '0') == ARGV[1] then
            redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
            return 1
        end
        return 0
        "#;
    let Ok(data) = serde_json::to_vec(items) else {
        return;
    };
    redis
        .run(async |conn| {
            redis::cmd("EVAL")
                .arg(script)
                .arg(2)
                .arg(keys(id).as_slice())
                .arg(version)
                .arg(data)
                .arg(TTL)
                .query_async::<i32>(conn)
                .await
        })
        .await;
}

pub async fn invalidate(redis: Cache, id: uuid::Uuid) {
    // The database write already committed. Don't report failure if Redis is down.
    redis
        .run(async |conn| {
            redis::cmd("EVAL")
                .arg("redis.call('DEL', KEYS[1]) return redis.call('INCR', KEYS[2])")
                .arg(2)
                .arg(keys(id).as_slice())
                .query_async::<u64>(conn)
                .await
        })
        .await;
}
