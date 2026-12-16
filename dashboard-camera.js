export const VIEW_STORAGE='minecad-dashboard-views-v1';
export function validDashboardPose(pose){
  return !!pose&&['planta','longitudinal','isometrico'].includes(pose.mode)&&Array.isArray(pose.center)&&pose.center.length===3&&pose.center.every(Number.isFinite)&&Array.isArray(pose.rotation)&&pose.rotation.length===2&&pose.rotation.every(Number.isFinite)&&Number.isFinite(pose.height)&&pose.height>0&&pose.height<1e8&&Number.isFinite(pose.azimuth);
}
export function mergeDashboardViews(published,local){
  const result={version:1,mines:{}};
  for(const source of [published,local])for(const [mine,views] of Object.entries(source?.mines||{}))for(const mode of ['planta','longitudinal','isometrico'])if(validDashboardPose(views?.[mode]))(result.mines[mine]??={})[mode]=views[mode];
  return result;
}

export function dashboardFitHeight(THREE,box,normal,up,aspect){
  const right=new THREE.Vector3().crossVectors(up,normal).normalize(),vertical=new THREE.Vector3().crossVectors(normal,right).normalize();
  let xMin=Infinity,xMax=-Infinity,yMin=Infinity,yMax=-Infinity;
  for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
    const p=new THREE.Vector3(x,y,z),a=p.dot(right),b=p.dot(vertical);xMin=Math.min(xMin,a);xMax=Math.max(xMax,a);yMin=Math.min(yMin,b);yMax=Math.max(yMax,b);
  }
  return Math.max(1,yMax-yMin,(xMax-xMin)/Math.max(.01,aspect))*1.12;
}
