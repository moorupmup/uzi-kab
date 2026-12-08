use crate::repository::{err, rows, Database};
use rusqlite::{params, Connection, OptionalExtension};
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Deserialize)]
struct Rename { id: String, code: String, from: String, to: String }
fn renames() -> &'static Vec<Rename> {
    static DATA: std::sync::OnceLock<Vec<Rename>> = std::sync::OnceLock::new();
    DATA.get_or_init(|| serde_json::from_str(include_str!("../../src/catalog-renames.json")).unwrap())
}

impl Database {
    // Called after archive snapshots have been frozen, under MAINTENANCE.
    // Only catalog labels change: studies, form snapshots and legacy source
    // tables retain the text that belonged to the original documents.
    pub(crate) fn migrate_catalog_names(&self, c: &Connection) -> Result<(), String> {
        for rule in renames() {
            let marker = format!("catalog_rename_{}", rule.id);
            if c.query_row("SELECT value FROM metadata WHERE key=?", [&marker], |r| r.get::<_, String>(0)).optional().map_err(err)?.is_some() { continue; }
            let types = rows(c, "SELECT id,name,code FROM templates WHERE lower(code)=?", [&rule.code])?;
            let mut labels = Vec::new();
            let mut configs = Vec::new();
            let has_config = crate::lifecycle::exists(c, "template_config")?;
            for kind in &types {
                let id = kind["id"].as_i64().ok_or("Некорректный вид исследования")?;
                if kind["name"] == rule.from { labels.push(kind.clone()); }
                if has_config {
                    if let Some(saved) = rows(c, "SELECT template_id,revision,config_json FROM template_config WHERE template_id=?", [id])?.pop() {
                        let config: Value = serde_json::from_str(saved["config_json"].as_str().ok_or("Повреждены настройки вида исследования")?).map_err(err)?;
                        if config["name"] == rule.from { configs.push((saved, config)); }
                    }
                }
            }
            let keys = ["BASE.DECISION", "CONFIG.ADDITION", "CONFIG.USERS_PARAMS"].map(|root| format!("{root}.{}", rule.code));
            let nodes: Vec<Value> = if types.is_empty() { Vec::new() } else {
                Self::user_templates_from(c)?.into_iter().filter(|node| node["folder"] == true && node["name"] == rule.from &&
                    node["key"].as_str().is_some_and(|key| keys.iter().any(|expected| key.eq_ignore_ascii_case(expected)))).collect()
            };
            let changes = labels.len() + configs.len() + nodes.len();
            // A failed backup leaves all labels and the completion marker intact.
            let backup = if changes > 0 {
                Some(self.backup_from(c, &format!("before-catalog-rename-{}.db", chrono::Local::now().format("%Y%m%d-%H%M%S-%f")))?)
            } else { None };
            let tx = c.unchecked_transaction().map_err(err)?;
            for kind in &labels {
                tx.execute("UPDATE templates SET name=? WHERE id=? AND name=?", params![rule.to, kind["id"].as_i64(), rule.from]).map_err(err)?;
            }
            for (saved, original) in &configs {
                let revision = saved["revision"].as_i64().ok_or("Некорректная версия настроек")?;
                let mut config = original.clone();
                config["name"] = json!(rule.to);
                config["revision"] = json!(revision + 1);
                let changed = tx.execute("UPDATE template_config SET revision=?,config_json=? WHERE template_id=? AND revision=?",
                    params![revision + 1, config.to_string(), saved["template_id"].as_i64(), revision]).map_err(err)?;
                if changed != 1 { return Err("Настройки вида исследования изменились во время обновления.".into()); }
            }
            if !nodes.is_empty() {
                tx.execute_batch("CREATE TABLE IF NOT EXISTS user_template_tree(id INTEGER PRIMARY KEY,node_json TEXT NOT NULL)").map_err(err)?;
                for original in &nodes {
                    let mut node = original.clone();
                    node["name"] = json!(rule.to);
                    node["revision"] = json!(original["revision"].as_i64().unwrap_or(0) + 1);
                    tx.execute("INSERT INTO user_template_tree(id,node_json) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET node_json=excluded.node_json",
                        params![node["id"].as_i64(), node.to_string()]).map_err(err)?;
                }
            }
            if changes > 0 {
                let previous = json!({"templates":labels,"configurations":configs.iter().map(|(saved, _)|saved).collect::<Vec<_>>(),"sections":nodes});
                tx.execute("INSERT INTO audit(entity,entity_id,previous_json,saved_at) VALUES('catalog_rename',0,?,datetime('now'))", [previous.to_string()]).map_err(err)?;
            }
            let report = json!({"code":rule.code,"from":rule.from,"to":rule.to,"templates":labels.len(),"configurations":configs.len(),"sections":nodes.len(),"backup":backup});
            tx.execute("INSERT INTO metadata(key,value) VALUES(?,?)", params![marker, report.to_string()]).map_err(err)?;
            tx.commit().map_err(err)?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const OLD: &str = "УЗИ брюшной полости";
    const NEW: &str = "УЗИ брюшной полости и забрюшинного пространства";
    const MARKER: &str = "catalog_rename_brooho_expanded_name_v1";

    fn fixture() -> Database {
        let root = std::env::temp_dir().join(format!("uzi-catalog-rename-{}", chrono::Utc::now().timestamp_nanos_opt().unwrap()));
        std::fs::create_dir_all(&root).unwrap();
        let db = Database::new(root.join("uzi.db"));
        let c = Connection::open(&db.path).unwrap();
        c.execute_batch(include_str!("../schema.sql")).unwrap();
        c.execute_batch(include_str!("../extended.sql")).unwrap();
        c.execute_batch("PRAGMA user_version=3;INSERT INTO metadata VALUES('migration','synthetic'),('lifecycle_v1','{}'),('empty_orphan_cleanup_v1','{}'),('doctor_signatures_v1','{}'),('study_decisions_v1','{}');INSERT INTO doctors VALUES(1,'Тестовый врач',0);INSERT INTO patients(id,name,search_name,gender) VALUES(1,'Тест','тест','F');CREATE TABLE legacy_book_users(id,research_id,name,key_name,level_id,position,status_hidden,status_root,value);INSERT INTO legacy_book_users VALUES(1,0,'Заключения','BASE.DECISION',0,1,0,1,''),(2,0,'Дополнения','CONFIG.ADDITION',0,2,0,1,''),(3,0,'Параметры','CONFIG.USERS_PARAMS',0,3,0,1,'');").unwrap();
        c.execute("INSERT INTO templates VALUES(777,?,'BROOHO')", [OLD]).unwrap();
        c.execute("INSERT INTO templates VALUES(888,?,'universal')", [OLD]).unwrap();
        for (id, parent, key) in [(11,1,"BASE.DECISION.brooho"),(12,2,"CONFIG.ADDITION.BROOHO"),(13,3,"CONFIG.USERS_PARAMS.BROOHO")] {
            c.execute("INSERT INTO legacy_book_users VALUES(?,777,?,?,?, ?,0,1,'')", params![id, OLD, key, parent, id]).unwrap();
        }
        c.execute("INSERT INTO legacy_book_users VALUES(14,777,?,'',11,14,0,0,'Исходный текст')", [OLD]).unwrap();
        c.execute("INSERT INTO studies(id,patient_id,date,template_id,doctor_id,title,conclusion,addition,fields_json,legacy_version,origin,status) VALUES(1,1,'2026-12-01',777,1,?,'Прежнее заключение','','{\"description\":{\"value\":\"Прежний текст\",\"type\":\"text\"}}','1','native','final')", [OLD]).unwrap();
        db
    }
    fn clean(db: Database) { std::fs::remove_dir_all(db.path.parent().unwrap()).unwrap(); }
    fn input(id: Option<i64>) -> crate::repository::StudyInput {
        serde_json::from_value(json!({"id":id,"revision":1,"patientId":1,"templateId":777,"doctorId":1,"date":"2026-12-01","conclusion":"Тест","addition":"","fields":{"description":{"value":"Прежний текст","type":"text"}},"status":"final","templateVersion":"1"})).unwrap()
    }
    fn config(c: &Connection) {
        c.execute_batch("CREATE TABLE template_config(template_id INTEGER PRIMARY KEY,revision INTEGER NOT NULL,config_json TEXT NOT NULL)").unwrap();
        let config = json!({"id":777,"code":"brooho","name":OLD,"formCode":"brooho","version":"1","revision":4,"hidden":false,"gender":"F","options":{"pechen":[{"value":"custom_local","label":"Свой вариант","baseValue":"__text","hidden":false}]},"extra":"Сохранить"});
        c.execute("INSERT INTO template_config VALUES(777,4,?)", [config.to_string()]).unwrap();
    }

    #[test]
    fn startup_renames_catalog_once_keeps_documents_and_preserves_a_recoverable_backup() {
        let db = fixture();
        let old = db.study(1).unwrap();
        db.ensure_schema().unwrap();
        let c = db.open().unwrap();
        assert_eq!(Database::template_settings(&c,777).unwrap()["name"],NEW);
        assert_eq!(Database::template_settings(&c,888).unwrap()["name"],OLD);
        assert_eq!(db.study(1).unwrap(), old);
        let nodes = db.user_templates().unwrap();
        for id in [11,12,13] { assert_eq!(nodes.as_array().unwrap().iter().find(|n|n["id"]==id).unwrap()["name"],NEW); }
        assert_eq!(nodes.as_array().unwrap().iter().find(|n|n["id"]==14).unwrap()["name"],OLD);
        assert_eq!(c.query_row("SELECT name FROM legacy_book_users WHERE id=11", [], |r|r.get::<_,String>(0)).unwrap(), OLD);
        let report: String = c.query_row("SELECT value FROM metadata WHERE key=?", [MARKER], |r|r.get(0)).unwrap();
        let report: Value = serde_json::from_str(&report).unwrap();
        let backup = Connection::open(report["backup"].as_str().unwrap()).unwrap();
        assert_eq!(backup.query_row("SELECT name FROM templates WHERE id=777", [], |r|r.get::<_,String>(0)).unwrap(), OLD);
        assert_eq!(report["templates"],1); assert_eq!(report["sections"],3);
        db.ensure_schema().unwrap();
        assert_eq!(db.backups().unwrap().as_array().unwrap().len(),1);
        assert_eq!(c.query_row("SELECT count(*) FROM audit WHERE entity='catalog_rename'", [], |r|r.get::<_,i64>(0)).unwrap(),1);
        db.save_study(input(Some(1))).unwrap(); assert_eq!(db.study(1).unwrap()["title"],OLD);
        let fresh = db.save_study(input(None)).unwrap(); assert_eq!(db.study(fresh).unwrap()["title"],NEW);
        c.execute("UPDATE templates SET name='Название врача' WHERE id=777", []).unwrap();
        db.ensure_schema().unwrap(); assert_eq!(Database::template_settings(&c,777).unwrap()["name"],"Название врача");
        drop(backup); drop(c); clean(db);
    }

    #[test]
    fn configured_name_and_native_sections_change_without_losing_user_options_or_phrases() {
        let db = fixture(); let c = db.open().unwrap(); config(&c);
        c.execute_batch("CREATE TABLE user_template_tree(id INTEGER PRIMARY KEY,node_json TEXT NOT NULL)").unwrap();
        let original = Database::user_templates_from(&c).unwrap().into_iter().find(|n|n["id"]==11).unwrap();
        let mut custom = original.clone(); custom["name"] = json!("Раздел врача"); custom["revision"] = json!(8);
        c.execute("INSERT INTO user_template_tree VALUES(11,?)",[custom.to_string()]).unwrap();
        let original_config = Database::template_settings(&c,777).unwrap();
        db.migrate_catalog_names(&c).unwrap();
        let current = Database::template_settings(&c,777).unwrap();
        assert_eq!(current["name"],NEW); assert_eq!(current["revision"],5);
        for key in ["options","hidden","gender","formCode","version","extra"] { assert_eq!(current[key],original_config[key]); }
        assert_eq!(c.query_row("SELECT revision FROM template_config WHERE template_id=777",[],|r|r.get::<_,i64>(0)).unwrap(),5);
        let nodes = Database::user_templates_from(&c).unwrap();
        assert_eq!(nodes.iter().find(|n|n["id"]==11).unwrap(),&custom);
        assert_eq!(nodes.iter().find(|n|n["id"]==12).unwrap()["name"],NEW);
        assert_eq!(nodes.iter().find(|n|n["id"]==14).unwrap()["value"],"Исходный текст");
        db.migrate_catalog_names(&c).unwrap(); assert_eq!(Database::template_settings(&c,777).unwrap()["revision"],5);
        drop(c); clean(db);
    }

    #[test]
    fn custom_names_are_preserved_and_no_backup_is_created_when_there_is_nothing_to_rename() {
        let db = fixture(); let c = db.open().unwrap(); config(&c);
        c.execute("UPDATE templates SET name='Личный протокол' WHERE id=777",[]).unwrap();
        let mut custom = Database::template_settings(&c,777).unwrap(); custom["name"]=json!("Личный протокол");
        c.execute("UPDATE template_config SET config_json=? WHERE template_id=777",[custom.to_string()]).unwrap();
        c.execute("UPDATE legacy_book_users SET name='Личный раздел' WHERE id IN (11,12,13)",[]).unwrap();
        db.migrate_catalog_names(&c).unwrap();
        assert_eq!(Database::template_settings(&c,777).unwrap(),custom);
        assert_eq!(db.backups().unwrap().as_array().unwrap().len(),0);
        assert_eq!(c.query_row("SELECT name FROM templates WHERE id=888",[],|r|r.get::<_,String>(0)).unwrap(),OLD);
        drop(c); clean(db);
    }

    #[test]
    fn failed_backup_leaves_catalog_and_completion_marker_unchanged() {
        let db = fixture(); let c = db.open().unwrap(); config(&c);
        std::fs::write(db.path.parent().unwrap().join("backups"),"blocked").unwrap();
        assert!(db.migrate_catalog_names(&c).is_err());
        assert_eq!(Database::template_settings(&c,777).unwrap()["name"],OLD);
        assert_eq!(c.query_row("SELECT name FROM templates WHERE id=777",[],|r|r.get::<_,String>(0)).unwrap(),OLD);
        assert_eq!(c.query_row("SELECT count(*) FROM metadata WHERE key=?",[MARKER],|r|r.get::<_,i64>(0)).unwrap(),0);
        drop(c); clean(db);
    }

    #[test]
    fn section_write_failure_rolls_back_both_catalog_and_configuration() {
        let db = fixture(); let c = db.open().unwrap(); config(&c);
        c.execute_batch("CREATE TABLE user_template_tree(id INTEGER PRIMARY KEY,node_json TEXT NOT NULL CHECK (id NOT IN (11,12,13)))").unwrap();
        assert!(db.migrate_catalog_names(&c).is_err());
        assert_eq!(c.query_row("SELECT name FROM templates WHERE id=777",[],|r|r.get::<_,String>(0)).unwrap(),OLD);
        let current = Database::template_settings(&c,777).unwrap(); assert_eq!(current["name"],OLD); assert_eq!(current["revision"],4);
        assert_eq!(c.query_row("SELECT count(*) FROM metadata WHERE key=?",[MARKER],|r|r.get::<_,i64>(0)).unwrap(),0);
        assert_eq!(c.query_row("SELECT count(*) FROM audit WHERE entity='catalog_rename'",[],|r|r.get::<_,i64>(0)).unwrap(),0);
        drop(c); clean(db);
    }
}
