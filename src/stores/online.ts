import {computed,ref,shallowRef,onScopeDispose} from 'vue'
import {defineStore} from 'pinia'
import {io} from 'socket.io-client'
import {current,seat,type Action,type Entry,type Snapshot} from '../game/swiss'
import {replay,type Side} from '../game/engine'

export const useOnline=defineStore('online',()=>{
 const socket=io({autoConnect:false,transports:['websocket'],timeout:5000})
 const code=ref(location.hash.slice(1).toUpperCase())
 const open=ref(!!code.value),snap=shallowRef<Snapshot>(),message=ref(''),connected=ref(false)
 const pending=ref(false),show=ref(true),now=ref(Date.now())
 let offset=0,entry:Entry|undefined
 let interval:number|undefined
 const room=computed(()=>snap.value?.room)
 const me=computed(()=>snap.value?.me||'')
 const round=computed(()=>room.value?.rounds.length||0)
 const game=computed(()=>room.value&&current(room.value)?.games.find(m=>seat(m,me.value)))
 const side=computed(()=>game.value&&seat(game.value,me.value))
 const active=computed(()=>!!game.value&&show.value)
 const history=computed(()=>game.value?.moves??[])
 const position=computed(()=>replay(history.value,room.value?.rule??'five'))
 const phase=computed(()=>game.value?.result?'ended':!connected.value||pending.value||side.value!==position.value.turn?'waiting':'playing')
 const host=computed(()=>room.value?.players[0]?.id===me.value&&!round.value)
 const duration=computed(()=>Math.max(0,Math.ceil(((room.value?.nextAt??game.value?.deadline??0)-now.value)/1000)))
 function player(id:string){return room.value?.players.find(p=>p.id===id)?.name??''}
 function label(s:Side){return game.value?player(game.value[s]):''}
 function setCode(value:string){
 code.value=value
 window.history.replaceState(null,'',location.pathname+location.search+(value?'#'+value:''))
 }
 function close(){
 socket.disconnect()
 window.clearInterval(interval)
 snap.value=undefined;connected.value=false;pending.value=false;entry=undefined
 setCode('')
 message.value='';open.value=false
 }
 function enter(data:Entry){
 entry=data;pending.value=true;message.value=''
 if(socket.connected)socket.emit('enter',entry)
 else socket.connect()
 }
 function send(a:Action){
 if(!connected.value||pending.value)return
 message.value=''
 if(a.type==='move')pending.value=true
 socket.emit('action',a)
 }
 function put(i:number){
 if(phase.value==='playing')send({type:'move',round:round.value,ply:history.value.length,i})
 }
 function resign(){
 if(confirm('Nhận thua ván này? Bạn vẫn tham gia các vòng sau.'))send({type:'resign',round:round.value})
 }
 function leave(){
 if(!room.value){close();return}
 if(!connected.value){close();return}
 if(round.value&&!room.value.finished){
 if(confirm('Đồng hồ vẫn chạy khi rời giải. Giữ đường dẫn để vào lại trên trình duyệt này.'))close()
 }else if(round.value)close()
 else send({type:'leave'})
 }
 socket.on('connect',()=>{if(entry)socket.emit('enter',entry)})
 socket.on('connect_error',()=>{
 message.value='Chưa kết nối được máy chủ. Đang thử lại…'
 pending.value=false
 })
 socket.on('disconnect',()=>{
 connected.value=false;pending.value=false
 if(snap.value)message.value='Mất kết nối. Đang vào lại phòng…'
 })
 socket.on('ticket',({code,token}:{code:string,token:string})=>{
 if(!entry)return
 entry={...entry,code,token};setCode(code)
 try{localStorage.setItem('caro-room-'+code,token)}catch{/* reconnect only within this page */}
 })
 socket.on('state',(state:Snapshot)=>{
 const changed=round.value!==state.room.rounds.length
 if(changed||!snap.value)show.value=!state.room.finished
 const prior=game.value
 const next=current(state.room)?.games.find(m=>seat(m,state.me))
 if(!changed&&prior&&next&&prior.moves.length===next.moves.length)next.moves=prior.moves
 offset=state.now-Date.now();now.value=state.now
 if(interval===undefined)interval=window.setInterval(()=>now.value=Date.now()+offset,250)
 snap.value=state;connected.value=true;pending.value=false;message.value=''
 })
 socket.on('left',()=>{
 try{localStorage.removeItem('caro-room-'+code.value)}catch{/* session only */}
 close()
 })
 socket.on('notice',(text:string)=>{
 message.value=text;pending.value=false
 if(!snap.value){
 if(entry?.token)try{localStorage.removeItem('caro-room-'+entry.code)}catch{/* session only */}
 entry=undefined;socket.disconnect()
 }
 })
 function join(name:string,value:string){
 const code=value.trim().toUpperCase()
 let token=''
 try{token=localStorage.getItem('caro-room-'+code)||''}catch{/* session only */}
 enter({name,code,token,rule:'five',seconds:60})
 }
 if(code.value&&/^[A-Z2-9]{6}$/.test(code.value)){
 try{if(localStorage.getItem('caro-room-'+code.value))join('',code.value)}catch{/* manual join */}
 }
 onScopeDispose(close)
 return {open,code,snap,room,me,round,host,game,side,active,show,history,position,phase,duration,now,connected,pending,message,player,label,enter,join,leave,put,resign,send}
})
