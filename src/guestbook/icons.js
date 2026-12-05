export function boardIcon(kind) {
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg'), path=document.createElementNS(ns,'path');
  svg.setAttribute('class','gb-icon');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',kind==='heart' ? 'M20.5 4.8a5.2 5.2 0 0 0-7.4 0L12 6l-1.1-1.2a5.2 5.2 0 0 0-7.4 7.4l1.2 1.2L12 21l7.3-7.6 1.2-1.2a5.2 5.2 0 0 0 0-7.4Z' : 'M20 11a8 8 0 0 1-8 8H9l-5 3 1.5-5A8 8 0 1 1 20 11Z');
  svg.append(path);return svg;
}
