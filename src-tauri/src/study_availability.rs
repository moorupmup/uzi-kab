use crate::repository::{Database,rows};
use rusqlite::Connection;
use serde_json::Value;
use std::collections::HashSet;

pub fn unavailable(code:&str)->bool{
 static DATA:std::sync::OnceLock<Value>=std::sync::OnceLock::new();
 DATA.get_or_init(||serde_json::from_str(include_str!("../../src/study-availability.json")).unwrap())["hiddenCodes"]
  .as_array().unwrap().iter().any(|value|value.as_str().is_some_and(|value|value.eq_ignore_ascii_case(code)))
}

impl Database{
 pub(crate) fn unavailable_template(c:&Connection,id:i64)->Result<bool,String>{
  let settings=Self::template_settings(c,id)?;
  Ok(unavailable(settings["code"].as_str().unwrap_or(""))||unavailable(settings["formCode"].as_str().unwrap_or("")))
 }
 pub(crate) fn available_user_templates(c:&Connection,entries:Vec<Value>)->Result<Vec<Value>,String>{
  let mut kinds=HashSet::new();
  for kind in rows(c,"SELECT id FROM templates",[])?{let id=kind["id"].as_i64().unwrap();if Self::unavailable_template(c,id)?{kinds.insert(id);}}
  let mut removed:HashSet<i64>=entries.iter().filter(|entry|{
   let key=entry["key"].as_str().unwrap_or("").to_ascii_lowercase();
   kinds.contains(&entry["templateId"].as_i64().unwrap_or(0))||
    ["base.decision.","config.addition.","config.users_params."].iter().any(|prefix|key.strip_prefix(prefix).is_some_and(|suffix|unavailable(suffix.split('.').next().unwrap_or(""))))
  }).filter_map(|entry|entry["id"].as_i64()).collect();
  loop{let previous=removed.len();for entry in &entries{if removed.contains(&entry["parentId"].as_i64().unwrap_or(0)){if let Some(id)=entry["id"].as_i64(){removed.insert(id);}}}if previous==removed.len(){break}}
  Ok(entries.into_iter().filter(|entry|!removed.contains(&entry["id"].as_i64().unwrap_or(0))).collect())
 }
}

#[cfg(test)]mod tests{
 use super::*;
 use serde_json::json;
 #[test]fn hides_retired_catalog_and_dictionary_without_rewriting_old_database(){
  let root=std::env::temp_dir().join(format!("uzi-availability-{}",chrono::Utc::now().timestamp_nanos_opt().unwrap()));std::fs::create_dir_all(&root).unwrap();
  let db=Database::new(root.join("uzi.db"));let c=Connection::open(&db.path).unwrap();
  c.execute_batch(include_str!("../schema.sql")).unwrap();c.execute_batch(include_str!("../extended.sql")).unwrap();
  c.execute_batch("PRAGMA user_version=3;INSERT INTO metadata VALUES('migration','synthetic');INSERT INTO patients(id,name,search_name,gender) VALUES(1,'Тест','тест','F');INSERT INTO doctors VALUES(1,'Тестовый врач',0);").unwrap();
  for (index,code) in ["BROOHO","ginekol","universal","moloch","pochki","shit","eho_kg","beremen14","TRIMESTR","koleno","POS_POJAS","BEREMEN","beremen1","BEREMEN2","POZ_SHEJA"].iter().enumerate(){c.execute("INSERT INTO templates VALUES(?,?,?)",rusqlite::params![100+index as i64,code,code]).unwrap();}
  c.execute_batch("CREATE TABLE legacy_book_users(id,research_id,name,key_name,level_id,position,status_hidden,status_root,value);INSERT INTO legacy_book_users VALUES(1,0,'Общие','CONFIG.USERS_PARAMS',0,1,0,1,''),(2,100,'Печень','CONFIG.USERS_PARAMS.BROOHO',1,2,0,1,''),(3,109,'Суставы','CONFIG.USERS_PARAMS.koleno',1,3,0,1,''),(4,0,'Вложенный','',3,4,0,1,''),(5,0,'Текст скрытого вида','',4,5,0,0,'Сохранить текст'),(6,100,'Текст печени','',2,6,0,0,'Видимый текст'),(7,0,'Беременность','BASE.DECISION.BEREMEN2',0,7,0,1,''),(8,0,'Потомок без вида','',7,8,0,0,'Сохранить'),(9,0,'Общая фраза','',1,9,0,0,'Общий текст');INSERT INTO studies(id,patient_id,date,template_id,doctor_id,title,conclusion,addition,fields_json,legacy_version,origin,status) VALUES(1,1,'2026-11-01',109,1,'Старое исследование','Прежнее заключение','','{\"description\":{\"value\":\"Прежнее описание\",\"type\":\"text\"}}','1','native','final');").unwrap();
  let before=rows(&c,"SELECT * FROM legacy_book_users ORDER BY id",[]).unwrap();let schema=rows(&c,"SELECT sql FROM sqlite_master ORDER BY name",[]).unwrap();
  let info=db.info().unwrap();assert_eq!(info["templates"].as_array().unwrap().len(),7);assert!(Database::template_hidden(&c,109).unwrap());assert!(!Database::template_hidden(&c,100).unwrap());
  let nodes=db.user_templates().unwrap();assert_eq!(nodes.as_array().unwrap().iter().map(|n|n["id"].as_i64().unwrap()).collect::<Vec<_>>(),vec![1,2,6,9]);
  let settings=db.catalog_settings().unwrap();assert_eq!(settings["templates"].as_array().unwrap().len(),7);assert!(settings["presets"].as_array().unwrap().iter().all(|p|!unavailable(p["code"].as_str().unwrap())));
  let old=db.study(1).unwrap();assert_eq!(old["fields"]["description"]["value"],"Прежнее описание");assert_eq!(old["formSnapshot"]["code"],"koleno");
  assert_eq!(rows(&c,"SELECT * FROM legacy_book_users ORDER BY id",[]).unwrap(),before);assert_eq!(rows(&c,"SELECT sql FROM sqlite_master ORDER BY name",[]).unwrap(),schema);
  let input=|id:Option<i64>|serde_json::from_value(json!({"id":id,"revision":1,"patientId":1,"templateId":109,"doctorId":1,"date":"2026-11-01","conclusion":"Прежнее заключение","addition":"","fields":old["fields"],"status":"final","templateVersion":"1"})).unwrap();
  assert!(db.save_study(input(None)).unwrap_err().contains("скрыт"));db.save_study(input(Some(1))).unwrap();assert_eq!(db.study(1).unwrap()["formSnapshot"],old["formSnapshot"]);
  let changed=db.mutate_template_tree(serde_json::from_value(json!({"action":"edit","id":6,"revision":0,"text":"Обновлённый видимый текст"})).unwrap()).unwrap();assert!(changed["entries"].as_array().unwrap().iter().all(|n|![3,4,5,7,8].contains(&n["id"].as_i64().unwrap())));
  c.execute_batch("CREATE TABLE IF NOT EXISTS template_config(template_id INTEGER PRIMARY KEY,revision INTEGER NOT NULL,config_json TEXT NOT NULL);INSERT INTO template_config VALUES(109,1,'{\"id\":109,\"name\":\"Переименованный\",\"code\":\"koleno\",\"formCode\":\"universal\",\"version\":\"1\",\"hidden\":false,\"revision\":1,\"options\":{}}');").unwrap();assert!(Database::template_hidden(&c,109).unwrap());assert_eq!(db.info().unwrap()["templates"].as_array().unwrap().len(),7);
  drop(c);std::fs::remove_dir_all(root).unwrap();
 }
}
