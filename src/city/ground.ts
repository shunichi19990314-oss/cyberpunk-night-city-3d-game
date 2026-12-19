// Rain-slick streets use the same mirrored camera as the canal, with asphalt grain
// breaking the highlight into puddles and long, uneven neon reflections.
export const pedestrianFloor = `
  uniform sampler2D reflection;
  uniform sampler2D asphalt;
  uniform vec2 screen;

  vec3 pavement(vec2 grid, vec2 street, vec3 light){
    vec2 p = world.xz;
    vec2 delta = p-cameraPosition.xz;
    float distance = length(delta);
    float near = 1.-smoothstep(50.,170.,distance);
    vec2 loc = abs(street);
    vec2 line = loc.x<loc.y ? vec2(grid.y,loc.x) : vec2(grid.x,loc.y);
    float along = max(loc.x,loc.y);
    float q = line.y;
    float edge = smoothstep(5.43,5.55,q);
    vec2 st = p*.11;
    float surface = texture2D(asphalt,st).r;
    float patches = texture2D(asphalt,st*.27+.16).r;
    float rough = clamp((surface-.16)*3.7,0.,1.);
    float water = clamp((.36-patches)*3.4+.17,0.,.72);
    float grit = texture2D(asphalt,st*2.8).r;
    vec2 tile = abs(fract(grid*vec2(.8,1.2))-.5);
    float joints = smoothstep(.48,.495,max(tile.x,tile.y))*edge*near;
    float curb = 1.-smoothstep(.04,.1,abs(q-5.47));
    float gutter = 1.-smoothstep(.05,.095,abs(q-5.24));
    float stripes = step(.11,fract(line.x*.46));
    float lines = (1.-smoothstep(.03,.085,abs(q-4.92))) * step(6.4,along);
    float center = (1.-smoothstep(.024,.068,abs(q-.14)))*step(11.4,along);
    float dashed = step(11.4,along)*(1.-smoothstep(.038,.077,abs(q-2.55))) * step(.46,fract(line.x*.25));
    float crosswalk = step(6.32,along)*step(along,9.9)*step(q,4.89)*smoothstep(.46,.53,fract(q*1.15));
    float stopLine = (1.-smoothstep(.11,.17,abs(along-10.87)))*step(q,4.92);
    float marking = clamp(dashed+lines+stopLine+crosswalk+curb*stripes*.4,0.,1.);
    vec3 base = vec3(.048,.073,.109)*(1.+edge*.24)+.15*light;
    base += (light*.39+vec3(.32,.39,.45)) * marking * near;
    base += center*vec3(.71,.4,.08)*near;
    base *= (surface*2.7+grit*.84)*(1.-joints*.6-gutter*.66);

    vec2 ref = gl_FragCoord.xy/screen;
    ref.y=1.-ref.y;
    vec2 variation = vec2(surface-.29,grit-.3);
    vec2 offset = variation*vec2(.054,.41)*(1.1-water)*(.66+.34*near);
    vec3 reflected = texture2D(reflection,ref+offset).rgb*.79;
    reflected += texture2D(reflection,ref-offset*.74).rgb*.55;
    reflected += texture2D(reflection,ref+offset*.27).rgb*.3;
    float fresnel = .38+.62*smoothstep(0.,9.,distance);
    float reflectivity = (.32+water*.56+.12*rough)*mix(1.,.58,edge);
    vec3 col = base*(1.-water*.4) + reflected*reflectivity*fresnel*(1.-joints*.8);
    col += vec3(.01,.035,.058) * exp(-distance*.04);
    return col;
  }
`
