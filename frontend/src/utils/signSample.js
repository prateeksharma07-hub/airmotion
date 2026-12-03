const open = [
  [0,0],[-.37,-.28],[-.56,-.47],[-.72,-.62],[-.87,-.69],
  [-.43,-.86],[-.52,-1.18],[-.55,-1.43],[-.57,-1.62],
  [-.12,-.96],[-.14,-1.35],[-.16,-1.64],[-.17,-1.84],
  [.17,-.9],[.2,-1.25],[.23,-1.5],[.24,-1.67],
  [.42,-.71],[.51,-.95],[.57,-1.16],[.61,-1.32]
];

export function createSignSample(kind = 'reference') {
  const attempt = kind === 'attempt';
  return {
    version: 1, title: attempt ? 'Sample attempt' : 'Side sweep · motion drill',
    frames: Array.from({ length: 56 }, (_, index) => {
      const time = index / 55;
      const lift = Math.sin(time * Math.PI);
      return {
        time: index * 40,
        hands: [{
          side: 'Right',
          points: open.map(([x, y], point) => {
            const tilt = attempt ? -.16 : .04;
            const xpos = x * Math.cos(tilt) - y * Math.sin(tilt);
            const ypos = x * Math.sin(tilt) + y * Math.cos(tilt);
            return [
              .34 + (attempt ? .17 : .31) * time + xpos * .105,
              .45 - (attempt ? .035 : .085) * lift + ypos * .105,
              point === 0 ? 0 : (attempt ? .013 : .006) * Math.abs(x)
            ];
          })
        }]
      };
    })
  };
}
