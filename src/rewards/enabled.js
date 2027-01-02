// Only platform builds include the collection. The standard web game
// does not initialize a store, request ads or add geometry.
export const limitedBikes=import.meta.env?.MODE==='douyin'||import.meta.env?.MODE==='crazygames'
