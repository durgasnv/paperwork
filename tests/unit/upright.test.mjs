import test from 'node:test';
import assert from 'node:assert/strict';
import {jpegTurn} from '../../dist/upright.js';
const jpeg=(turn,little=true)=>{const b=new Uint8Array(40),v=new DataView(b.buffer);v.setUint16(0,0xffd8);v.setUint16(2,0xffe1);v.setUint16(4,34);v.setUint32(6,0x45786966);v.setUint16(12,little?0x4949:0x4d4d);v.setUint16(14,42,little);v.setUint32(16,8,little);v.setUint16(20,1,little);v.setUint16(22,0x0112,little);v.setUint16(24,3,little);v.setUint32(26,1,little);v.setUint16(30,turn,little);return b;};
test('reads the EXIF turn from both byte orders',()=>{for(const turn of [1,3,6,8])for(const little of [true,false])assert.equal(jpegTurn(jpeg(turn,little)),turn);});
test('files without a usable turn count as upright',()=>{
 assert.equal(jpegTurn(new Uint8Array([0xff,0xd8,0xff,0xda,0,2,0,0])),1);assert.equal(jpegTurn(new Uint8Array([1,2,3])),1);assert.equal(jpegTurn(jpeg(99)),1);assert.equal(jpegTurn(jpeg(6).subarray(0,24)),1);
});
