// Operate in linear light before the normal output conversion. Lift the
// darkest blue channel slightly and compress the shoulder per channel so
// bright bodywork retains its highlights without flattening the paint.
export const exposure = `
  vec3 develop(vec3 color) {
    vec3 x=max(color,0.);
    float y=dot(x,vec3(.2126,.7152,.0722));
    x*=.81+.27*smoothstep(.004,.22,y);
    x+=vec3(.00055,.0011,.0016);
    vec3 hot=max(vec3(0.),x-.39);
    return min(x,vec3(.39))+.625*hot/(.625+hot);
  }
`

// The occlusion test is in world space: the illuminated air vanishes behind
// a tree even if the sun itself is outside the view. Fixed sampling distances
// keep the shafts stable at silhouettes without a temporal history buffer.
export const atmosphere = `
  vec3 shaftLight(vec3 ray,float distance,float alignment) {
    float halo=smoothstep(.67,.995,alignment);
    if(halo<=0. || localSun<=0. || distance<=2.)return vec3(0.);
    float light=0.;
    vec3 p=(localProjection*vec4(cameraPosition,1.)).xyz*.5+.5;
    vec3 dt=(localProjection*vec4(ray,0.)).xyz*.5;
    #ifdef TRACK_COMPACT
      light=smoothstep(2.,48.,distance)*.71;
    #else
      for(int i=0;i<8;i++){
        float d=4.+float(i)*(3.56+float(i)*.34);
        float share=1.-smoothstep(distance-5.,distance+4.,d);
        light+=texture(localDepth,p+dt*d)*share*.125;
      }
    #endif
    vec3 tint=mix(vec3(1.,.872,.638),vec3(1.,.559,.235),dusk);
    return tint*(.046+.098*dusk)*light*halo*localSun;
  }
`

// Vertex colour describes base reflectance. Separate skylight from the warm
// key so a shadow can cool the surface without tinting local light sources.
export const trackMaterials = `
  float alignment=max(dot(ray,lightDir),0.);
  float lit=1.-branch;
  vec3 skyFill=mix(vec3(.264,.35,.475),vec3(.132,.165,.264),dusk);
  vec3 keyLight=mix(vec3(1.18,.972,.681),vec3(.92,.442,.168),dusk);
  float amount=1.;
  #if defined(SCENERY) || defined(RACING_SURFACE) || defined(INFIELD) || defined(PAVEMENT)
    amount=clamp(dot(face,lightDir)/max(lightDir.y,.24),0.,1.52);
  #endif
  #ifdef SCENERY
    float upward=clamp(face.y*.5+.5,0.,1.);
    amount=max(dot(face,lightDir),0.)*1.06;
    skyFill*=.57+.67*upward;
    // Rolled steel and wire pick up a thin sky edge and a directional glint.
    float rim=1.-abs(dot(ray,face));
    float glint=pow(max(0.,dot(reflect(ray,face),lightDir)),45.);
    skyFill+=vec3(.127,.145,.166)*rim*rim*upward;
    amount+=1.16*glint;
    outgoingLight*=.83;
  #endif
  #ifdef RACING_SURFACE
    float patches=moisture(trackPoint.xz*.48);
    vec3 worn=texture2D(map,vMapUv,2.45).rgb*vColor.rgb;
    float rubber=smoothstep(.043,.113,worn.g);
    outgoingLight=mix(outgoingLight,worn,.21*(1.-ice)*(1.-wetness));
    outgoingLight*=mix(.71,1.,rubber)*(.84+.23*patches);
    outgoingLight*=vec3(1.,.996,.965);
  #endif
  #ifdef LAWN
    vec2 alt=vec2(vMapUv.y,-vMapUv.x)*1.73+vec2(.07,.43);
    vec3 thatch=texture2D(map,alt).rgb*vColor.rgb;
    float root=texture2D(map,trackPoint.xz*.016).g;
    vec3 turf=mix(outgoingLight,thatch,.37);
    turf=mix(turf,vec3(dot(turf,vec3(.24,.63,.13))),.215);
    turf*=mix(vec3(.66,.51,.515),vec3(1.06,.75,.53),smoothstep(.206,.46,root));
    outgoingLight=mix(turf,outgoingLight,ice);
  #endif
  #ifdef PAVEMENT
    float dirt=1.;
    #ifdef USE_MAP
      dirt=texture2D(map,trackPoint.xz*.48).r;
    #endif
    outgoingLight*=.49+.21*dirt;
    outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.27,.63,.10))),.086);
  #endif
  #ifdef TREES
    float crown=smoothstep(.09,.96,vMapUv.y);
    float leaf=smoothstep(.012,.235,outgoingLight.g);
    float back=alignment*alignment*alignment;
    float scatter=leaf*back*(.23+.77*crown);
    float luma=dot(outgoingLight,vec3(.27,.66,.07));
    outgoingLight=mix(outgoingLight,vec3(luma),.16);
    outgoingLight*=mix(vec3(.92,.69,.66),vec3(1.),ice);
    skyFill*=.81+.52*crown;
    amount=(.32+.64*crown)*(.56+.61*leaf)+scatter*1.04;
    lit=1.-.78*branch;
  #endif
  #ifdef MAPPED_FINISH
    amount=finishType==TYPE_CITY_FACADE?max(dot(face,lightDir),0.):.71;
  #elif defined(BILLBOARD)
    amount=.71;
  #endif
  vec3 diffuse=skyFill+keyLight*amount*lit;
  vec3 cloudLight=mix(vec3(.574,.693,.775),vec3(.362,.363,.427),dusk);
  diffuse=mix(diffuse,cloudLight,overcast);
  shade=mix(diffuse,moonlit,afterDark);
`

export const trackFinish = `
  float depth=length(delta);
  vec3 air=mix(vec3(.284,.432,.53),vec3(.371,.212,.155),dusk);
  air=mix(air,vec3(.285,.401,.462),.54*overcast);
  float mist=(.044+.052*dusk+.04*overcast)*smoothstep(11.,142.,depth);
  outgoingLight=mix(outgoingLight,air,mist*(1.-afterDark));
  outgoingLight+=shaftLight(ray,depth,alignment);
  outgoingLight=develop(outgoingLight);
`
