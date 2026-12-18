// Accounts and network progression. Use PostgreSQL in production; SQLite for local play.
import {randomBytes, timingSafeEqual, scrypt} from 'node:crypto';
import {promisify} from 'node:util';
import pg from 'pg';

const hash=promisify(scrypt);
let rows, close;
if (process.env.DATABASE_URL) {
  const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:8,connectionTimeoutMillis:5000});
  pool.on('error',e=>console.error('PostgreSQL',e.message));
  rows=async (q,...args)=>(await pool.query(q,args)).rows;
  close=()=>pool.end();
} else {
  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(process.env.SQLITE_PATH || 'players.sqlite');
  rows=async (q,...args)=>db.prepare(q.replace(/\$\d+/g,'?')).all(...args);
  close=()=>db.close();
}
await rows('CREATE TABLE IF NOT EXISTS cv_players (uid TEXT PRIMARY KEY, name TEXT NOT NULL, salt TEXT NOT NULL, digest TEXT NOT NULL, kills INT DEFAULT 0, deaths INT DEFAULT 0, wins INT DEFAULT 0, credits INT DEFAULT 0)');
await rows('CREATE TABLE IF NOT EXISTS cv_friends (sender TEXT REFERENCES cv_players(uid), target TEXT REFERENCES cv_players(uid), PRIMARY KEY(sender,target))');
export {close};

export async function authenticate(action,name,password){
  const uid=name.toLowerCase();
  const found=(await rows('SELECT * FROM cv_players WHERE uid=$1',uid))[0];
  const salt=found?.salt || randomBytes(24).toString('hex');
  const digest=await hash(password,salt,64);
  if(action==='register'){
    const user=await rows('INSERT INTO cv_players(uid,name,salt,digest) VALUES ($1,$2,$3,$4) ON CONFLICT(uid) DO NOTHING RETURNING *',uid,name,salt,digest.toString('hex'));
    if(!user.length)return null;
    return user[0];
  }
  return found && timingSafeEqual(digest,Buffer.from(found.digest,'hex')) ? found:null;
}

export async function contact(uid,other,remove){
  if(!uid||!other||uid===other)return;
  if(remove)await rows('DELETE FROM cv_friends WHERE (sender=$1 AND target=$2) OR (sender=$3 AND target=$4)',uid,other,other,uid);
  else await rows('INSERT INTO cv_friends (sender,target) SELECT $1,uid FROM cv_players WHERE uid=$2 ON CONFLICT(sender,target) DO NOTHING',uid,other);
}

export async function contacts(uid){
  if(!uid)return [];
  return rows(`SELECT p.uid,p.name,CASE WHEN a.sender IS NULL THEN 'received' WHEN b.sender IS NULL THEN 'sent' ELSE 'friends' END AS status
    FROM cv_players p LEFT JOIN cv_friends a ON a.sender=$1 AND a.target=p.uid LEFT JOIN cv_friends b ON b.sender=p.uid AND b.target=$2
    WHERE a.sender IS NOT NULL OR b.sender IS NOT NULL LIMIT 128`,uid,uid);
}

export async function award(uid,kills,deaths,wins,credits){
  if(!uid)return;
  await rows('UPDATE cv_players SET kills=kills+$1,deaths=deaths+$2,wins=wins+$3,credits=credits+$4 WHERE uid=$5',kills,deaths,wins,credits,uid);
}
