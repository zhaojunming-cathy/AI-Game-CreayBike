// Optional local analysis. No network access. This material stays outside the game.
import {mkdir} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
const [source='reference.mp4',dest='analysis/reference']=process.argv.slice(2)
const ids=[0,24,63,103,144,197,215,224,231,240,247,257,267,302,332,360]
await mkdir(dest,{recursive:true})
function frames(select,output,format=''){
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',source,'-an','-vf',"select='"+select+"'"+format,'-fps_mode','passthrough','-q:v','2',join(dest,output)])
}
frames(ids.map(n=>'eq(n,'+n+')').join('+'),'shot-%02d.png')
frames('lt(n,360)*not(mod(n,6))','overview-%d.jpg',',scale=250:250,tile=5x4')
frames('gte(n,204)*lt(n,264)','airtime.jpg',',scale=190:190,tile=10x6')
// Six sheets in decoder order with all first 360 frames. The endpoint
// (frame 360) is already available at full resolution as shot-16.png.
frames('lt(n,360)','continuity-%d.jpg',',scale=142:142,tile=10x6:padding=1:color=0x192320')
console.log('Reference keyframes at n/24 seconds:',ids.join(', '))
