import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

test('all four missions can be beaten in two pulses and preserve recorded bests', () => {
  const elements = new Map();
  const document = {
    createElement: () => ({}),
    getElementById(id) {
      if (!elements.has(id)) {
        elements.set(id, {
          options: [],
          append(option) { this.options.push(option); },
          getContext: () => ({}),
          addEventListener() {}
        });
      }
      return elements.get(id);
    }
  };
  const values = new Map();
  const localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  };
  // Use the browser entry point with a minimal DOM and exercise the same simulation as the game loop.
  const source = readFileSync(new URL('../riftwright.js', import.meta.url), 'utf8')
    .replace(/^import[^\n]*\n/, '');
  vm.runInNewContext(source + `
    selectMission(1);
    assert.equal(missionIndex, 0);
    for(let index=0;index<missions.length;index++){
      selectMission(index);
      assert.equal(missionIndex,index);
      for(const targetStage of [0,1]){
        let found=false;
        for(let tick=0;tick<480&&!found;tick++){
          time+=4*dt;
          for(let angle=-25;angle<=25;angle++){
            if(mission.gravityOnly){well.x=360;well.y=230+angle*4;}
            else mirror.a=angle*Math.PI/180;
            if(predict().result!=='hit')continue;
            launch();
            for(let step=0;pulse&&step<600;step++)simulate();
            assert.equal(stage,targetStage+1);
            found=true;
            break;
          }
        }
        assert.ok(found, mission.title+' objective '+(targetStage+1));
      }
      assert.equal(bestScores[index],2);
      assert.equal(get('missionActions').hidden,index===missions.length-1);
    }
    assert.deepEqual(JSON.parse(localStorage.getItem(saveKey)),[2,2,2,2]);
    restart();
    assert.equal(stage,0);
    assert.equal(shots,0);
    assert.equal(bestScores[missionIndex],2);
  `, { document, localStorage, assert, performance, requestAnimationFrame() {}, addEventListener() {} });
});
