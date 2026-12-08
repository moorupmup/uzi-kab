use crate::repository::{Database,err};
use rusqlite::{params,OptionalExtension,TransactionBehavior};
use serde::Serialize;
use serde_json::{Value,json};
thread_local!{static ACTOR:std::cell::Cell<Option<i64>>=const{std::cell::Cell::new(None)};}
pub struct ActorScope(Option<i64>);
impl ActorScope{pub fn new(id:i64)->Self{Self(ACTOR.with(|a|a.replace(Some(id))))}}
impl Drop for ActorScope{fn drop(&mut self){ACTOR.with(|a|a.set(self.0));}}
pub fn audit(tx:&rusqlite::Transaction<'_>,action:&str,id:i64)->Result<(),String>{
    if let Some(actor)=ACTOR.with(|a|a.get()){tx.execute("INSERT INTO access_audit(actor_id,action,entity_id) VALUES(?,?,?)",params![actor,action,id]).map_err(err)?;}Ok(())
}

#[derive(Clone,Serialize,Debug)]
#[serde(rename_all="camelCase")]
pub struct User {pub id:i64,pub username:String,pub name:String,pub role:String,pub doctor_id:Option<i64>}
#[derive(Default)]pub struct Security;
#[derive(Clone,Copy)]pub enum Permission{Read,Write,Admin}

fn existing_operator(c:&rusqlite::Connection)->Result<Option<User>,String>{
 c.query_row("SELECT id,username,display_name,role,doctor_id FROM app_users WHERE enabled=1 AND role='admin' ORDER BY id LIMIT 1",[],|r|Ok(User{id:r.get(0)?,username:r.get(1)?,name:r.get(2)?,role:r.get(3)?,doctor_id:r.get(4)?})).optional().map_err(err)
}
impl Security{
 // A single local operator has all application permissions. Retain the existing
 // administrator identity for audit history without changing any saved account.
 pub fn user(&self,db:&Database)->Result<User,String>{
  let mut c=db.open()?;
  if let Some(user)=existing_operator(&c)?{return Ok(user)}
  let tx=c.transaction_with_behavior(TransactionBehavior::Immediate).map_err(err)?;
  if let Some(user)=existing_operator(&tx)?{return Ok(user)}
  let mut username="local_operator".to_string();let mut suffix=1;
  while tx.query_row("SELECT count(*) FROM app_users WHERE username=? COLLATE NOCASE",[&username],|r|r.get::<_,i64>(0)).map_err(err)?>0{username=format!("local_operator_{suffix}");suffix+=1;}
  // Avoid assigning a new identity to an old audit/attachment/bundle actor.
  let last:i64=tx.query_row("SELECT COALESCE(max(id),0) FROM (SELECT id FROM app_users UNION ALL SELECT actor_id FROM access_audit UNION ALL SELECT actor_id FROM attachments UNION ALL SELECT actor_id FROM study_bundles)",[],|r|r.get(0)).map_err(err)?;
  let id=last.checked_add(1).ok_or("Не удалось создать локальный профиль")?;
  let user=User{id,username,name:"Локальный пользователь".into(),role:"admin".into(),doctor_id:None};
  // This is an unusable password marker, not a shared or empty password.
  tx.execute("INSERT INTO app_users(id,username,display_name,password_hash,role,enabled) VALUES(?,?,?,'!passwordless-local-operator','admin',1)",params![user.id,user.username,user.name]).map_err(err)?;
  tx.execute("INSERT INTO access_audit(actor_id,action) VALUES(?,'local_access_setup')",[user.id]).map_err(err)?;
  tx.commit().map_err(err)?;Ok(user)
 }
 pub fn require(&self,db:&Database,_permission:Permission)->Result<User,String>{self.user(db)}
 pub fn status(&self,db:&Database)->Result<Value,String>{Ok(json!({"setupRequired":false,"user":self.user(db)?}))}
}

#[cfg(test)]mod tests{
 use super::*;
 fn fixture()->Database{
  let root=std::env::temp_dir().join(format!("uzi-local-{}",chrono::Utc::now().timestamp_nanos_opt().unwrap()));std::fs::create_dir_all(&root).unwrap();
  let db=Database::new(root.join("uzi.db"));let c=rusqlite::Connection::open(&db.path).unwrap();c.execute_batch(include_str!("../schema.sql")).unwrap();c.execute_batch(include_str!("../extended.sql")).unwrap();c.pragma_update(None,"user_version",2).unwrap();db
 }
 fn clean(db:Database){std::fs::remove_dir_all(db.path.parent().unwrap()).unwrap()}
 #[test]fn opens_new_database_once_without_setup_and_keeps_auditing(){
  let db=fixture();let security=Security::default();let state=security.status(&db).unwrap();assert_eq!(state["setupRequired"],false);assert_eq!(state["user"]["role"],"admin");
  let user=security.require(&db,Permission::Admin).unwrap();let next=Security::default().require(&db,Permission::Write).unwrap();assert_eq!(user.id,next.id);
  let mut c=db.open().unwrap();assert_eq!(c.query_row("SELECT count(*) FROM app_users",[],|r|r.get::<_,i64>(0)).unwrap(),1);
  let tx=c.transaction().unwrap();{let _actor=ActorScope::new(user.id);audit(&tx,"test_local_write",7).unwrap();}tx.commit().unwrap();assert_eq!(c.query_row("SELECT actor_id FROM access_audit WHERE action='test_local_write'",[],|r|r.get::<_,i64>(0)).unwrap(),user.id);drop(c);clean(db)
 }
 #[test]fn existing_accounts_and_hashes_are_unchanged_and_access_never_expires(){
  let db=fixture();let c=db.open().unwrap();c.execute_batch("INSERT INTO app_users(id,username,display_name,password_hash,role,enabled,revision) VALUES(5,'admin','Existing owner','original-hash','admin',1,4),(6,'reader','Reader','reader-hash','viewer',1,2);").unwrap();
  let before=crate::repository::rows(&c,"SELECT * FROM app_users ORDER BY id",[]).unwrap();let security=Security::default();
  for permission in [Permission::Read,Permission::Write,Permission::Admin]{let user=security.require(&db,permission).unwrap();assert_eq!(user.id,5);assert_eq!(user.name,"Existing owner");}
  assert_eq!(crate::repository::rows(&c,"SELECT * FROM app_users ORDER BY id",[]).unwrap(),before);drop(c);clean(db)
 }
 #[test]fn missing_active_admin_does_not_reenable_accounts_or_reuse_historical_actors(){
  let db=fixture();let c=db.open().unwrap();c.execute_batch("INSERT INTO app_users(id,username,display_name,password_hash,role,enabled) VALUES(1,'local_operator','Reader','reader-hash','viewer',1),(2,'disabled','Disabled owner','old-hash','admin',0);INSERT INTO access_audit(actor_id,action) VALUES(50,'historical');").unwrap();
  let user=Security::default().require(&db,Permission::Admin).unwrap();assert_eq!(user.id,51);assert_eq!(user.username,"local_operator_1");assert_eq!(c.query_row("SELECT enabled FROM app_users WHERE id=2",[],|r|r.get::<_,i64>(0)).unwrap(),0);assert_eq!(c.query_row("SELECT password_hash FROM app_users WHERE id=1",[],|r|r.get::<_,String>(0)).unwrap(),"reader-hash");drop(c);clean(db)
 }
 #[test]fn opening_a_restored_database_needs_no_previous_account_or_password(){
  let db=fixture();db.ensure_schema().unwrap();let backup=db.backup().unwrap();
  let before=Security::default().user(&db).unwrap();db.restore_backup(std::path::Path::new(&backup).file_name().unwrap().to_str().unwrap(),before.id).unwrap();
  let state=Security::default().status(&db).unwrap();assert_eq!(state["setupRequired"],false);assert_eq!(state["user"]["role"],"admin");assert!(state["user"]["id"].as_i64().unwrap()>before.id);clean(db)
 }
}
