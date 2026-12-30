export const prefs={
 read(key,defaultValue){
   try{return localStorage.getItem('cloudbreak.'+key)??defaultValue}catch{return defaultValue}
 },
 write(key,value){
   try{localStorage.setItem('cloudbreak.'+key,String(value))}catch{}
 }
}
