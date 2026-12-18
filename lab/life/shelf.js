// Editorial metadata only. Every card opens the same project reader and editor.
export const workshopShelf=[
 {id:'night-market',demo:'night',title:'夜市停电',tag:'资源争夺',role:'小岚',art:'./preview/night.svg',
  prompt:'最后一块电池，给谁？',hook:'今晚的片子还没交，直播车断了电。隔壁阿泽的冷柜也停了。仓库只剩一块电池，你是先去拿，还是等他查完温度？'},
 {id:'court',demo:'court',title:'一库银，两封急报',tag:'架空朝堂 · 四季',role:'摄政',art:'./life/court.svg',
  prompt:'两封折子同时到了，先批哪一封？',hook:'河上催钱补堤，北营催钱发饷。库里只剩两封银票，你得在渡口开闸前查清楚，银子到底花到了哪里。'},
 {id:'signal',demo:'signal',title:'我们本来不会认识',tag:'恋爱综艺 · 四天',role:'青禾',art:'./life/signal.svg',
  prompt:'要是那天没上天台呢？',hook:'四个人住在一栋小屋，收工后各有去处。你只有两张邀约卡。先去找人，还是贴张字条，看看谁会来厨房等你？'}
].map(({demo,...card})=>{
 const base='./preview/create/?demo='+demo+'&mode='
 return {...card,play:base+'play',edit:base+'edit'}
})
