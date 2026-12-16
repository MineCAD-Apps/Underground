export const VIEW_STORAGE='minecad-dashboard-views-v1';
export function validDashboardPose(pose){
  return !!pose&&['planta','longitudinal'].includes(pose.mode)&&Array.isArray(pose.center)&&pose.center.length===3&&pose.center.every(Number.isFinite)&&Array.isArray(pose.rotation)&&pose.rotation.length===2&&pose.rotation.every(Number.isFinite)&&Number.isFinite(pose.height)&&pose.height>0&&pose.height<1e8&&Number.isFinite(pose.azimuth);
}
export function mergeDashboardViews(published,local){
  const result={version:1,mines:{}};
  for(const source of [published,local])for(const [mine,views] of Object.entries(source?.mines||{}))for(const mode of ['planta','longitudinal'])if(validDashboardPose(views?.[mode]))(result.mines[mine]??={})[mode]=views[mode];
  return result;
}
