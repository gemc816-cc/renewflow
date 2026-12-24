import {LOCAL_KEY,type LocalDb} from './local-store.ts';
import {z} from 'zod';
const uuid=z.string().uuid(), source=z.string().min(1).max(100), seed=source;
const optional=z.string().max(500).nullable().optional(), short=z.string().min(1).max(160);
const isoDate=z.string().regex(/^\d{4}-\d{2}-\d{2}$/), stamp=z.string().datetime({offset:true});
const money=z.string().regex(/^\d{1,16}(\.\d{1,4})?$/),code=z.string().regex(/^[A-Z]{3}$/);
const url=z.string().max(1000).url().refine(v=>v.startsWith('https://')).nullable().optional();
const provider=z.enum(['apple','google','direct','other']);
const list=<T extends z.ZodType>(schema:T)=>z.array(schema).max(2000);
const base=z.object({id:uuid});
const pref=z.object({locale:z.enum(['zh-TW','en','ja','ko','th','id','es','pt','vi']),timezone:z.string().max(80),reminder_time:z.string().regex(/^\d{2}:\d{2}$/),day_before_time:z.string().regex(/^\d{2}:\d{2}$/).nullable(),renewal_day_time:z.string().regex(/^\d{2}:\d{2}$/).nullable(),display_currency:code});
export const migrationSchema=z.object({
 version:z.literal(1),apply_preferences:z.boolean(),profile:pref,
 institutions:list(base.extend({name:short,name_en:short,country_code:short,kind:z.enum(['bank','wallet','fintech','virtual_card','other'])})),
 services:list(base.extend({name:short,category:optional,website:url})),
 billing_accounts:list(base.extend({provider,account_label:short,store_region:optional,management_url:url})),
 payment_methods:list(base.extend({label:short,institution_id:seed.nullable(),type_code:short,last4:z.string().regex(/^\d{4}$/).nullable(),country_code:optional,active:z.boolean()})),
 subscriptions:list(base.extend({service_id:seed,plan:optional,app_account:optional,category:optional,billing_provider:provider,billing_account_id:uuid.nullable(),store_region:optional,management_url:url,amount:money,currency:code,cycle_unit:z.enum(['month','day']),cycle_interval:z.number().int().min(1).max(3650),next_renewal_date:isoDate,anchor_day:z.number().int().min(1).max(31),anchor_eom:z.boolean(),billing_timezone:z.string().max(80),status:z.enum(['active','trial','payment_failed','non_renewing','paused','expired','deleted']),auto_renew:z.boolean(),notes:optional,created_at:stamp,updated_at:stamp})),
 subscription_payments:list(z.object({subscription_id:uuid,payment_method_id:uuid,priority:z.number().int().min(1).max(30)})),
 transactions:list(base.extend({subscription_id:uuid,cycle_date:isoDate,request_id:uuid,amount:money,currency:code,payment_method_id:uuid.nullable(),status:z.enum(['confirmed','failed','pending','refunded']),paid_at:stamp.nullable(),created_at:stamp})),
 payment_attempts:list(base.extend({subscription_id:uuid,cycle_date:isoDate,payment_method_id:uuid.nullable(),outcome:z.enum(['failed','pending','succeeded','unknown']),failure_reason:optional,observed_at:stamp})),
 subscription_history:list(base.extend({subscription_id:uuid,event:z.enum(['created','updated','payment_order']),before_data:z.unknown(),after_data:z.unknown(),created_at:stamp})),
 reminders:list(base.extend({subscription_id:uuid,cycle_date:isoDate,offset_days:z.number().int().min(0).max(1),scheduled_at:stamp,sent_at:stamp,read_at:stamp.nullable()}))
});
export type MigrationPayload=z.infer<typeof migrationSchema>;
export type MigrationReport={imported:number;skipped:number;failed:number};
export const MIGRATION_TABLES=['institutions','services','billing_accounts','payment_methods','subscriptions','subscription_payments','transactions','payment_attempts','subscription_history','reminders'] as const;
export function migrationCount(payload:MigrationPayload){return MIGRATION_TABLES.reduce((n,k)=>n+payload[k].length,0);}
export function prepareMigration(raw:string,apply_preferences=false):MigrationPayload{
 const d=JSON.parse(raw) as LocalDb;if(d.version!==1||d.user_id!=='local-device')throw Error('localStorageError');
 // Seed rows are shared on cloud and resolved through seed_key, not local IDs.
 const p=migrationSchema.parse({...d,apply_preferences,institutions:d.institutions.filter(x=>!x.seed_key),services:d.services.filter(x=>!x.seed_key),reminders:d.reminders.filter(x=>x.channel==='in_app'&&x.state==='sent')});
 // Strip arbitrary nested history to known fields; preserve payment order arrays.
 const fields=['id','service_id','plan','app_account','category','billing_provider','billing_account_id','store_region','management_url','amount','currency','cycle_unit','cycle_interval','next_renewal_date','anchor_day','anchor_eom','billing_timezone','status','auto_renew','revision','notes','created_at','updated_at'];
 const clean=(v:unknown)=>Array.isArray(v)?v.filter(x=>typeof x==='string').slice(0,30):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).filter(([k,val])=>fields.includes(k)&&(val===null||['string','number','boolean'].includes(typeof val)))):null;
 for(const h of p.subscription_history){h.before_data=clean(h.before_data);h.after_data=clean(h.after_data);}
 return p;
}
export function clearMigratedLocal(storage:Pick<Storage,'getItem'|'removeItem'>,original:string,report:MigrationReport,expected:number){
 if(report.failed!==0||report.imported+report.skipped!==expected||storage.getItem(LOCAL_KEY)!==original)return false;
 storage.removeItem(LOCAL_KEY);return true;
}
