use chrono::{DateTime, Utc};
use serde::{Deserialize, Deserializer, Serialize};
use uuid::Uuid;

#[derive(Serialize, Deserialize, sqlx::FromRow)]
pub struct Todo {
    pub id: Uuid,
    pub title: String,
    pub completed: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CreateTodo {
    pub title: String,
}

// Missing PATCH fields are allowed, explicit null values are invalid.
fn non_null<'de, T: Deserialize<'de>, D: Deserializer<'de>>(d: D) -> Result<Option<T>, D::Error> {
    T::deserialize(d).map(Some)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct UpdateTodo {
    #[serde(default, deserialize_with = "non_null")]
    pub title: Option<String>,
    #[serde(default, deserialize_with = "non_null")]
    pub completed: Option<bool>,
}

pub fn valid_title(raw: &str) -> Option<&str> {
    let title = raw.trim();
    (!title.is_empty() && !title.contains('\0') && title.chars().count() <= 255).then_some(title)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_titles_by_unicode_character() {
        assert_eq!(valid_title("  Đọc sách "), Some("Đọc sách"));
        assert!(valid_title("\t \n").is_none());
        assert!(valid_title("a\0b").is_none());
        assert!(valid_title(&"ở".repeat(255)).is_some());
        assert!(valid_title(&"ở".repeat(256)).is_none());
    }

    #[test]
    fn patch_accepts_false_but_rejects_null() {
        let patch: UpdateTodo = serde_json::from_str(r#"{"completed":false}"#).unwrap();
        assert_eq!(patch.completed, Some(false));
        assert!(serde_json::from_str::<UpdateTodo>(r#"{"title":null}"#).is_err());
    }
}
