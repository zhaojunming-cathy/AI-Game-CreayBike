// The browser has already invalidated GPU handles at this point. Dispose
// via Three while its old WebGL caches are still installed, so later track
// changes do not try to delete stale VAOs in the restored context. The
// scene, CPU vertex buffers, texture pixels and race state are all retained.
export function releaseGpu(...roots) {
  const resources=new Set()
  const add=resource=>{if(resource?.dispose)resources.add(resource)}
  function material(value){
    if(!value||resources.has(value))return
    if(Array.isArray(value))return value.forEach(material)
    add(value)
    for(const prop of Object.values(value))if(prop?.isTexture)add(prop)
    for(const {value:map} of Object.values(value.uniforms||{})){
      if(map?.isTexture&&!map.isRenderTargetTexture&&!map.isDepthTexture)add(map)
    }
  }
  for(const root of roots){
    if(!root)continue
    add(root.environment)
    root.traverse(node=>{
      if(node.isInstancedMesh)add(node)
      add(node.geometry)
      material(node.material)
      material(node.customDepthMaterial)
      add(node.skeleton?.boneTexture)
      add(node.shadow?.map)
    })
  }
  for(const resource of resources)resource.dispose()
}
