import {qrcode} from './vendor/qrcode-generator/qrcode.mjs';
import {interfaceText} from './customizer-language.js?v=f79fe1da4311';

export async function makeShareCard({look,url,image}) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  const font = getComputedStyle(document.documentElement).fontFamily;
  const background = ctx.createLinearGradient(0,0,0,1350);
  background.addColorStop(0,'#1e1916');
  background.addColorStop(.7,'#121212');
  ctx.fillStyle = background;
  ctx.fillRect(0,0,1080,1350);
  ctx.fillStyle = '#ff692d';
  ctx.fillRect(64,59,56,6);
  ctx.font = '600 34px '+font;
  ctx.fillStyle = '#f3ede6';
  ctx.fillText(interfaceText('奇迹鱿鱿'),64,124);
  const game = interfaceText(look.game==='spl3' ? '喷3' : '涂击队');
  ctx.fillStyle = '#c6b9b0';
  ctx.textAlign = 'right';
  ctx.fillText(game,1016,124);
  ctx.textAlign = 'left';

  const portrait = await createImageBitmap(image);
  try {
    ctx.drawImage(portrait,42,153,996,866);
  } finally {
    portrait.close();
  }
  ctx.fillStyle = '#52463e';
  ctx.fillRect(64,1036,952,2);
  ctx.fillStyle = '#fff8f1';
  const name = look.name || interfaceText('搭配');
  ctx.font = '700 56px '+font;
  ctx.fillText(name,64,1142,640);
  ctx.fillStyle = '#ff9369';
  ctx.font = '600 30px '+font;
  ctx.fillText(interfaceText('扫码试穿'),64,1223,640);

  const qr = qrcode(0,'L');
  qr.addData(url);
  qr.make();
  const modules = qr.getModuleCount();
  const cell = Math.floor(300/(modules+8));
  const square = (modules+8)*cell;
  const x = 1016-square, y = 1049;
  ctx.fillStyle = '#fff';
  ctx.fillRect(x,y,square,square);
  ctx.fillStyle = '#000';
  for (let row=0; row<modules; row++) {
    for (let col=0; col<modules; col++) {
      if (qr.isDark(row,col)) ctx.fillRect(x+(col+4)*cell,y+(row+4)*cell,cell,cell);
    }
  }
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob ? resolve(blob) : reject(Error('PNG unavailable')),'image/png'));
}
