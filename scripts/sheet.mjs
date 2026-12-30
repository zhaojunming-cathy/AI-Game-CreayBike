import sharp from 'sharp'
const [name,args='0,41,120,151,160,230,410,550,682,834,1185,1535',sz='354',columns='3',frac='1']=process.argv.slice(2)
const w=+sz,h=Math.round(w*+frac),cols=+columns,slides=args.split(',')
const tiles=await Promise.all(slides.map(async (s,i)=>({input:await sharp('qa/shots/'+name+'-'+s+'.jpg').resize(w,h,{fit:'contain',background:'#14232c'}).png().toBuffer(),left:i%cols*w,top:Math.floor(i/cols)*h})))
await sharp({create:{width:w*cols,height:h*Math.ceil(tiles.length/cols),channels:3,background:'#14232c'}}).composite(tiles).jpeg({quality:90}).toFile('qa/shots/'+name+'-sheet.jpg')
