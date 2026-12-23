'use strict';
// Independent reference: relaxes every (cell, collected) state until nothing improves.
// Shares no code with the game's searches, so both cannot hide the same mistake.
function optimum({terrain,width,height,start,goal,mustVisit=[],unit=false}){
  const cells=width*height,all=(1<<mustVisit.length)-1;
  const best=new Float64Array(cells*(all+1)).fill(Infinity);
  const collect=(cell,mask)=>mustVisit.reduce((m,target,i)=>target===cell?m|(1<<i):m,mask);
  best[start+cells*collect(start,0)]=0;
  for(let changed=true;changed;){
    changed=false;
    for(let state=0;state<best.length;state++){
      if(best[state]===Infinity)continue;
      const cell=state%cells,mask=(state-cell)/cells,row=Math.floor(cell/width),col=cell%width;
      for(const [r,c] of [[row-1,col],[row+1,col],[row,col-1],[row,col+1]]){
        if(r<0||c<0||r>=height||c>=width||terrain[r*width+c]==='hedge')continue;
        const next=r*width+c,price=unit?1:terrain[next]==='mud'?3:1,target=next+cells*collect(next,mask);
        if(best[state]+price<best[target]){best[target]=best[state]+price;changed=true;}
      }
    }
  }
  return best[goal+cells*all];
}
module.exports={optimum};
