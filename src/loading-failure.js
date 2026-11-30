const causes = '打不开的原因99%是因为：没开vpn🪜/网不好/vpn不好。';
const fixes = '解决方法：开vpn/买个好用的vpn/连个快的网/换一个浏览器/换一台设备/找你的朋友要一个vpn';

export function loadingFailure(context = '') {
  return (context ? context + '\n' : '') + causes + '\n' + fixes;
}
