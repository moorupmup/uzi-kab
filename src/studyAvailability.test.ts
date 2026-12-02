import {describe,it,expect} from 'vitest'
import {DatabaseSync} from 'node:sqlite'
import {availableTemplates,unavailableStudy} from './studyAvailability'
import {templateReader} from '../tools/templateReader'

describe('Study availability',()=>{
 it('matches stable codes independently of IDs, names and case',()=>{
  for(const code of ['beremen14','TRIMESTR','koleno','POS_POJAS','BEREMEN','beremen1','BEREMEN2','POZ_SHEJA'])expect(unavailableStudy(code)).toBe(true)
  for(const code of ['BROOHO','ginekol','universal','moloch','pochki','shit','eho_kg'])expect(unavailableStudy(code)).toBe(false)
  expect(unavailableStudy('custom_20','beremen14')).toBe(true)
 })
 it('hides descendants without a type and service branches even without a type row',()=>{
  const entries=[{id:1,parentId:0,templateId:0,key:'CONFIG.USERS_PARAMS'}, {id:2,parentId:1,templateId:42,key:'CONFIG.USERS_PARAMS.koleno'}, {id:3,parentId:2,templateId:0,key:''}, {id:4,parentId:1,templateId:7,key:''}, {id:5,parentId:0,templateId:0,key:'BASE.DECISION.BEREMEN2'}, {id:6,parentId:5,templateId:0,key:''}]
  const before=JSON.stringify(entries)
  expect(availableTemplates(entries,[{id:42,code:'koleno'},{id:7,code:'brooho'}]).map(e=>e.id)).toEqual([1,4])
  expect(JSON.stringify(entries)).toBe(before)
 })
 it('keeps archive dictionary reads and source rows intact',()=>{
  const db=new DatabaseSync(':memory:')
  try{
   db.exec("CREATE TABLE templates(id,name,code);INSERT INTO templates VALUES(7,'Печень','BROOHO'),(42,'Суставы','koleno');CREATE TABLE legacy_book_users(id,research_id,name,key_name,level_id,position,status_hidden,status_root,value);INSERT INTO legacy_book_users VALUES(1,42,'Суставы','',0,1,0,1,''),(2,0,'Текст','',1,2,0,0,'Оставить в базе'),(3,7,'Печень','',0,3,0,1,'');")
   expect(templateReader(db).map(e=>e.id)).toEqual([3]);expect(templateReader(db,true).map(e=>e.id)).toEqual([1,2,3])
   expect(db.prepare('SELECT count(*) AS n FROM legacy_book_users').get()?.n).toBe(3)
  }finally{db.close()}
 })
})
