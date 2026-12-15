// Portable scene archives use stored ZIP entries. Keep large GLBs as Blob slices
// throughout and accept only this writer's bounded, flat archive structure.
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const crcTable=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);
  return n;
});
async function checksum(blob){
  let value=0xffffffff;
  const size=2**20;
  for(let i=0;i<blob.size;i+=size){
    const bytes=new Uint8Array(await blob.slice(i,i+size).arrayBuffer());
    for(const b of bytes)value=(value>>>8)^crcTable[(value^b)&255];
  }
  return (value^0xffffffff)>>>0;
}
const check=ok=>{if(!ok)throw Error('invalidArchive');};
const read=async(file,start,size)=>new DataView(await file.slice(start,start+size).arrayBuffer());

function header(name,size,crc,offset,central){
  const path=encoder.encode(name),prefix=central?46:30,shift=central?2:0;
  const h=new DataView(new ArrayBuffer(prefix+path.length));
  h.setUint32(0,central?0x02014b50:0x04034b50,true);
  if(central){
    h.setUint16(4,20,true);
    h.setUint32(42,offset,true);
  }
  h.setUint16(4+shift,20,true);
  h.setUint16(6+shift,0x0800,true); // UTF-8
  h.setUint16(12+shift,0x21,true); // 1980-01-01
  h.setUint32(14+shift,crc,true);
  h.setUint32(18+shift,size,true);
  h.setUint32(22+shift,size,true);
  h.setUint16(26+shift,path.length,true);
  new Uint8Array(h.buffer,prefix).set(path);
  return h;
}

export async function pack(entries){
  const parts=[],directory=[];
  let offset=0;
  for(const [name,blob] of entries){
    const crc=await checksum(blob);
    const local=header(name,blob.size,crc,offset,false);
    directory.push(header(name,blob.size,crc,offset,true));
    parts.push(local,blob);
    offset+=local.byteLength+blob.size;
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,directory.length,true);
  end.setUint16(10,directory.length,true);
  end.setUint32(12,directory.reduce((n,h)=>n+h.byteLength,0),true);
  end.setUint32(16,offset,true);
  return new Blob([...parts,...directory,end],{type:'application/zip'});
}

export async function unpack(file,maxEntries,entryLimit){
  check(file.size>=22);
  const end=await read(file,file.size-22,22),count=end.getUint16(10,true);
  const start=end.getUint32(16,true),length=end.getUint32(12,true);
  check(end.getUint32(0,true)===0x06054b50&&end.getUint32(4,true)===0&&
    end.getUint16(8,true)===count&&end.getUint16(20,true)===0&&count>0&&count<=maxEntries&&
    length<=count*(46+80)&&start+length+22===file.size);
  const directory=await read(file,start,length);
  const entries=new Map();
  let at=0,offset=0;
  for(let n=0;n<count;n++){
    check(at+46<=length);
    const len=directory.getUint16(at+28,true);
    check(len>0&&len<=80&&at+46+len<=length);
    const name=decoder.decode(new Uint8Array(directory.buffer,at+46,len));
    const crc=directory.getUint32(at+16,true),size=directory.getUint32(at+24,true);
    check(!entries.has(name)&&size>0&&size<=entryLimit(name));
    // Require matching uncompressed length, path, offset and local metadata.
    const expected=header(name,size,crc,offset,true);
    const local=header(name,size,crc,offset,false),pos=offset+local.byteLength;
    check(pos+size<=start&&expected.byteLength===len+46);
    check(new Uint8Array(expected.buffer).every((b,i)=>directory.getUint8(at+i)===b));
    const actual=await read(file,offset,local.byteLength);
    check(new Uint8Array(local.buffer).every((b,i)=>actual.getUint8(i)===b));
    const blob=file.slice(pos,pos+size);
    check(await checksum(blob)===crc);
    entries.set(name,blob);
    at+=expected.byteLength;
    offset=pos+size;
  }
  check(at===length&&offset===start);
  return entries;
}
