import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createFastTapGuard} from '../src/fast-tap.js';

const mainSource=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');

function button(){
  return {
    closest(selector){
      return selector==='button:not(:disabled)'?this:null;
    }
  };
}

function pointer(target,extra={}){
  return {pointerType:'touch',button:0,pointerId:1,clientX:20,clientY:20,target,...extra};
}

test('a delayed native click is still ignored after a blocking prompt',()=>{
  const guard=createFastTapGuard(),target=button();
  guard.pointerDown(pointer(target),1000);
  assert.equal(guard.pointerUp(pointer(target),1080),target);
  guard.beginDispatch();
  assert.equal(guard.consumeClick(),false);
  guard.endDispatch();
  assert.equal(guard.consumeClick(),true);
  assert.equal(guard.consumeClick(),true);
});

test('the next intentional press can click again',()=>{
  const guard=createFastTapGuard(),target=button();
  guard.pointerDown(pointer(target),1000);
  guard.pointerUp(pointer(target),1080);
  guard.beginDispatch();
  guard.endDispatch();
  assert.equal(guard.consumeClick(),true);
  guard.pointerDown(pointer(target),1600);
  assert.equal(guard.consumeClick(),false);
  assert.equal(guard.pointerUp(pointer(target),1680),target);
});

test('mouse clicks are not treated as fast taps',()=>{
  const guard=createFastTapGuard(),target=button();
  guard.pointerDown(pointer(target,{pointerType:'mouse'}),1000);
  assert.equal(guard.pointerUp(pointer(target,{pointerType:'mouse'}),1080),null);
  assert.equal(guard.consumeClick(),false);
});

test('the app uses the fast tap guard for touch buttons',()=>{
  assert.match(mainSource,/from '\.\/fast-tap\.js'/);
  assert.match(mainSource,/createFastTapGuard\(/);
  assert.match(mainSource,/fastTapGuard\.consumeClick\(\)/);
  assert.doesNotMatch(mainSource,/performance\.now\(\)\+700/);
});
