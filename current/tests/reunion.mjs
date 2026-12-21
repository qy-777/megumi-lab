import assert from 'node:assert/strict'
import {backdrop,reunion} from '../create/theatre.js'

backdrop({reunion:{place:4,actions:[23],meters:[2],from:1}})
const d={people:[{id:0,name:'我'},{id:2,name:'甲'},{id:3,name:'乙'}],actions:[{id:23}],places:[{id:4,name:'厨房'}]}
const frame=(events=[],present=[],meter=1)=>({events,present,meters:{2:meter},location:4,choices:[]})
const answer=[0,1,'yes',0,'r0']
const g={step:2,seat:'r0',path:['idle','idle'],frames:[frame(),frame([answer],['r2']),frame()]}
assert.match(reunion(d,g),/甲/)
g.autos=[false,'熟睡']
assert.match(reunion(d,g),/甲 · 约好了，没在厨房碰面/)
g.autos=[]
for(const f of [frame([[0,1,'no',0,'r0']],['r2']),frame([[0,1,'contact',0,'r0']],['r2']),frame([[0,1,'yes',0,'r3']],['r2'])]){
 g.frames[1]=f
 assert.doesNotMatch(reunion(d,g),/甲|乙/)
}
g.frames[1]=frame([answer],['r2'],0)
g.frames[2]=frame([],[],0)
assert.doesNotMatch(reunion(d,g),/甲/)
g.frames[0].choices=[{kind:'yes',index:0,id:'confirm',peer:'r3'}]
g.path[0]='confirm'
g.frames[1]=frame([],['r3'])
assert.match(reunion(d,g),/乙/)
g.eye='r3'
assert.equal(reunion(d,g),'')
