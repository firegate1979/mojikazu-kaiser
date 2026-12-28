import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import type { DB, Result, Statement } from '../src/types';

type Bind = string|number|null;
class Prepared implements Statement {
  constructor(readonly db:DatabaseSync,readonly sql:string,readonly binds:Bind[]=[]) {}
  bind(...values:Bind[]):Statement { return new Prepared(this.db,this.sql,values); }
  async first<T=Record<string,unknown>>():Promise<T|null> {
    return this.db.prepare(this.sql).get(...this.binds) as T|undefined ?? null;
  }
  async all<T=Record<string,unknown>>():Promise<Result<T>> { return this.execute<T>(); }
  async run<T=Record<string,unknown>>():Promise<Result<T>> { return this.execute<T>(); }
  execute<T>():Result<T> {
    const stmt=this.db.prepare(this.sql);
    if (!stmt.columns().length) {
      const res=stmt.run(...this.binds);
      return {success:true,results:[],meta:{changes:Number(res.changes)}};
    }
    const before=Number(this.db.prepare('SELECT total_changes() AS n').get()?.n??0);
    const results=stmt.all(...this.binds) as T[];
    const after=Number(this.db.prepare('SELECT total_changes() AS n').get()?.n??0);
    return {success:true,results,meta:{changes:after-before}};
  }
}

/** Execute real SQLite with deployed schema; no Cloudflare/LINE WORKS accounts. */
export const migration=(name:'0002_kakemon'|'0003_cloud_save_and_iokun'|'0004_cognitive_profile'|'0005_cognitive_phase2')=>
  readFileSync(new URL('../migrations/'+name+'.sql',import.meta.url),'utf8');
export function createTestDb(options:{v2?:boolean}={}): DB & {raw:DatabaseSync;close():void} {
  const raw=new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys=ON');
  raw.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
  raw.exec(migration('0002_kakemon'));
  if (options.v2) raw.exec(migration('0003_cloud_save_and_iokun'));
  return {
    raw,
    close:()=>raw.close(),
    prepare:(sql:string)=>new Prepared(raw,sql),
    async batch<T>(statements:Statement[]):Promise<Result<T>[]> {
      raw.exec('BEGIN');
      try {
        const results=statements.map(s=>{
          if (!(s instanceof Prepared)||s.db!==raw) throw new TypeError('foreign database');
          return s.execute<T>();
        });
        raw.exec('COMMIT');
        return results;
      } catch(e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
}
