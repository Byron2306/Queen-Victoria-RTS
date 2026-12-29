import { expect, it } from 'vitest';
import { boardGeometry,marbleFrame } from '../../src/client/render/royal-board';
import { createPresentedWorld } from '../../src/client/intelligence/presented-world';
import { createPhase6SkirmishWorld } from '../../src/client/session/skirmish';
import { topologyForWorld } from '../../src/sim/territory';
import { createResponsiveBattlefieldLayout } from '../../src/client/render/responsive-battlefield';
import { screenPointToPlayableCell, tilePolygon } from '../../src/client/board/projection';
import { applyCameraToProjection } from '../../src/client/camera/camera-projection';

const world=createPhase6SkirmishWorld();
const topology=topologyForWorld(world);
const tiles=createPresentedWorld(world,'victoria').tiles;

it('keeps every marble slab inside its picking polygon and traces only perimeter edges',()=>{
  const layout=createResponsiveBattlefieldLayout(915,412);
  for(const zoom of [.6,1,1.55,2.4]) {
    const projection=applyCameraToProjection(layout.projection,{panX:-84,panY:38,zoom},layout.board);
    const {slabs,edges}=boardGeometry(tiles,projection,topology);
    expect(slabs).toHaveLength(topology.allPlayableCells().length);
    expect(edges).toHaveLength(128);
    slabs.forEach(({points},i)=>{
      const tile=tiles[i]!;
      expect(points).toEqual(tilePolygon(tile.cell,projection,topology.id));
      const center=points.reduce((p,c)=>({x:p.x+c.x/4,y:p.y+c.y/4}),{x:0,y:0});
      expect(screenPointToPlayableCell(center,projection,topology.id)).toEqual(tile.cell);
    });
    for(const {a,b} of edges) {
      const dx=b.x-a.x,dy=b.y-a.y;
      const exterior={x:(a.x+b.x)/2+dy*.05,y:(a.y+b.y)/2-dx*.05};
      expect(screenPointToPlayableCell(exterior,projection,topology.id)).toBeNull();
    }
  }
});

it('uses remembered polarity after a banner flip and checker parity in unexplored territory',()=>{
  for(const tile of tiles) {
    const white=marbleFrame({...tile,polarity:'white'});
    const black=marbleFrame({...tile,polarity:'black'});
    expect([0,3]).toContain(white);
    expect([1,2]).toContain(black);
    expect(marbleFrame({...tile,polarity:null})).toBe((tile.cell.x+tile.cell.y)%2 ? black : white);
  }
});
