export const MIN_PASSWORD_LENGTH=12;
export function passwordValid(password:string){return password.length>=MIN_PASSWORD_LENGTH&&password.length<=128&&/[A-Za-z]/.test(password)&&/[0-9]/.test(password);}
export function authErrorKey(error:unknown):string{
 const e=error as {code?:string;message?:string;status?:number};const code=e?.code??'',message=e?.message??String(error);
 if(code==='email_not_confirmed'||/email not confirmed/i.test(message))return 'authUnverified';
 if(code==='weak_password'||/weak password/i.test(message))return 'authWeak';
 if(['otp_expired','flow_state_expired','flow_state_not_found','bad_code_verifier','validation_failed'].includes(code)||/expired|invalid.*link/i.test(message))return 'authExpired';
 if(e?.status===429||/rate.limit|over_email_send_rate_limit|over_request_rate_limit/.test(code)||/rate limit/i.test(message))return 'authRateLimit';
 if(['user_already_exists','email_exists'].includes(code))return 'authEmailExists';
 if(code==='invalid_credentials'||/invalid login credentials/i.test(message))return 'authInvalid';
 if(/fetch|network/i.test(message))return 'errorNetwork';
 return 'errorGeneric';
}
export function authRedirect(origin:string,flow:'verify'|'recovery'){return new URL('/auth/'+flow,origin).toString();}
export function authGate(path:string,local:boolean,ready:boolean,verified:boolean,recovery:boolean){
 if(!ready)return 'loading';
 if(local)return 'app';
 if(recovery||path==='/auth/recovery')return 'recovery';
 return verified?'app':'login';
}
