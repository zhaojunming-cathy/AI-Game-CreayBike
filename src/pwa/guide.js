// Pick instructions, not capabilities, by platform. Only a real
// beforeinstallprompt event can activate the system install UI.
export function installGuide({userAgent:ua='',platform='',maxTouchPoints=0}={}){
  const ios=/iPhone|iPad|iPod/.test(ua)||(/Mac/.test(platform)&&maxTouchPoints>1)
  if(/MicroMessenger|FBAN|FBAV|Instagram|BytedanceWebview|; wv\)/i.test(ua)){
    return {title:'在浏览器中安装',steps:[
      '打开右上角菜单，选择「在浏览器中打开」。',
      ios?'在 Safari 点「共享」或「分享」，再选「添加到主屏幕」。':'在 Chrome 打开游戏，再点「安装游戏」。'
    ]}
  }
  if(ios)return {title:'添加到主屏幕',steps:[
    '在 Safari 点「共享」或「分享」。看不到时先点工具栏的「…」。',
    '选「添加到主屏幕」。如未显示，先点「查看更多」或上滑展开。',
    '如有「作为网页 App 打开」，保持开启，再点「添加」。'
  ],separate:true}
  if(/Android/.test(ua))return {title:'添加到主屏幕',steps:[
    '打开浏览器菜单，选择「安装应用」或「添加到主屏幕」。',
    '确认安装，再从主屏幕打开「云脊速降」。若只有网址快捷方式，请用 Chrome 打开游戏。'
  ]}
  if(/Mac/.test(platform)&&/Safari\//.test(ua)&&!/Chrom|Edg|OPR/.test(ua)){
    return {title:'添加到程序坞',steps:[
      '打开 Safari 的「文件」菜单，选择「添加到程序坞」。',
      '点「添加」后，从程序坞打开游戏。此功能需要 macOS Sonoma 或更新版本。'
    ],separate:true}
  }
  return {title:'安装到电脑',steps:[
    '用 Chrome 或 Edge 打开游戏，点击地址栏右侧的安装图标。',
    '选择「安装」。也可以在浏览器菜单中查找「将网页安装为应用」或「应用」。'
  ]}
}
