// The window: the sphere, the sky, the sun, the mountains and the northern
// lights, in one fragment shader on one triangle.

export const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }`;

export const FRAG = `#version 300 es
precision highp float;
uniform vec2 uC; uniform float uR; uniform mat3 uRot;
uniform sampler2D uDay; uniform sampler2D uNight;
uniform float uLamp; uniform float uPx; uniform vec2 uView; uniform float uT; uniform float uSink;
uniform vec3 uShade; uniform vec3 uGlow;
out vec4 o;
const float PI=3.14159265;
float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float grain(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float zig(float v){ return abs(fract(v)-.5)*2.; }
// A range of cut-paper mountains, every second peak in front of its neighbours.
// x: how far inside, y: lit face, z: snow.
vec3 range(vec2 s,float seed,float wide,float lo,float hi){
  float cell=floor(s.x/wide); vec3 r=vec3(0);
  for(float pass=0.;pass<2.;pass++) for(float k=-1.;k<=1.;k++){
    if(abs(mod(cell+k,2.)-pass)>.5) continue;
    float i=cell+k+seed*37.; float xp=(cell+k+.5+(h1(i)-.5)*.5)*wide;
    float h=mix(lo,hi,mix(h1(i+3.1),pass,.35)); float side=s.x<xp?.70+.35*h1(i+5.3):.72+.38*h1(i+7.7);
    float y=h-abs(s.x-xp)*h/(wide*side); float in1=smoothstep(-.7,.7,(y-s.y)*.8);
    if(in1<=0.) continue;
    float down=(h-s.y)/h;
    // One ridge runs down from the peak in three straight cuts.
    float bend=down<.34?down*.10:down<.62?.034-(down-.34)*.42:-.084+(down-.62)*.62;
    float edge=xp+bend*wide*(.8+.5*h1(i+9.));
    float cut=.30+.10*h1(i+2.)+(zig((s.x-xp)/(wide*.30)+h1(i))-.5)*.15;
    r=mix(r,vec3(1.,smoothstep(.7,-.7,s.x-edge),smoothstep(.7,-.7,(down-cut)*h)),in1);
    r.x=max(r.x,in1);
  }
  return r; }
vec3 outside(vec2 s){
  float up=s.y/uView.y;
  vec3 day=mix(vec3(.945,.975,.985),vec3(.775,.895,.945),smoothstep(.12,1.,up));
  // A low sun: flat rings, like a poster.
  float sun=length(s-vec2(uView.x*.13,uView.y*.40));
  float ring=smoothstep(.7,-.7,sun-uView.y*.115)*.75+smoothstep(.7,-.7,sun-uView.y*.19)*.3+smoothstep(.7,-.7,sun-uView.y*.275)*.22;
  day=mix(day,vec3(1.),min(1.,ring));
  vec3 night=mix(vec3(.022,.165,.255),vec3(.004,.060,.120),smoothstep(.0,.8,up));
  vec2 g=s/11.; vec2 gi=floor(g); float st=h2(gi);
  night+=step(.955,st)*smoothstep(1.5,.2,length((fract(g)-.5)*11.-(vec2(h2(gi+3.),h2(gi+7.))-.5)*7.))*(.25+.6*h2(gi+1.));
  // The aurora: three curtains with rays, brightest along their lower edge.
  float x=s.x/uView.y;
  for(float k=0.;k<3.;k++){
    float foot=.40+.15*k+.085*sin(x*(2.3+k*.7)+k*2.1+uT*.35)+.05*sin(x*5.3-k+uT*.6);
    float d=up-foot;
    float ray=.35+.65*grain(vec2(x*(34.-k*7.)+d*2.+uT*.5,k*9.))*(.55+.45*grain(vec2(x*5.+uT*.2,k*4.+2.)));
    float I=smoothstep(-.015,.02,d)*exp(-d*(5.2-k*.7))*ray*(.95-k*.2);
    vec3 hue=mix(vec3(.60,.92,.42),mix(vec3(.10,.74,.60),vec3(.02,.45,.80),smoothstep(.12,.42,d)),smoothstep(.0,.10,d));
    night+=hue*I*.85;
  }
  vec3 c=mix(day,night,uLamp);
  vec3 m=range(s+vec2(31.,-uView.y*.05),1.,uView.y*.40,uView.y*.22,uView.y*.50);
  c=mix(c,mix(mix(vec3(.55,.725,.825),vec3(.70,.835,.90),m.y),mix(vec3(.030,.160,.245),vec3(.050,.225,.310),m.y),uLamp),m.x);
  c=mix(c,mix(mix(vec3(.80,.90,.945),vec3(1.),m.y),mix(vec3(.12,.36,.44),vec3(.28,.60,.62),m.y),uLamp),m.x*m.z);
  m=range(s+vec2(4.,0.),2.,uView.y*.33,uView.y*.10,uView.y*.27);
  c=mix(c,mix(mix(vec3(.004,.26,.415),vec3(.07,.40,.60),m.y),mix(vec3(.006,.075,.130),vec3(.012,.115,.185),m.y),uLamp),m.x);
  c=mix(c,mix(mix(vec3(.66,.81,.89),vec3(.97,.99,1.),m.y),mix(vec3(.04,.20,.28),vec3(.09,.32,.38),m.y),uLamp),m.x*m.z*.96);
  return c; }
void main(){
  vec2 p=(gl_FragCoord.xy-uC)/uR; float r=length(p); float px=1./uR;
  float a=1.-smoothstep(1.-px,1.+px*.5,r);
  vec3 bg=outside(gl_FragCoord.xy/uPx+vec2(0.,uSink));
  if(a>0.){
  vec3 n=vec3(p,sqrt(max(0.,1.-r*r)));
  vec3 q=uRot*n;
  float lon=atan(q.x,q.z), lat=asin(clamp(q.y,-1.,1.));
  // Twelve paper gores, each glued a hair off from the next.
  float g=lon/(PI/6.); float gi=floor(g); float gf=fract(g);
  float cl=max(.05,cos(lat));
  float seam=min(gf,1.-gf)*(PI/6.)*cl*uR;
  vec2 uv=vec2(lon/(2.*PI)+.5, .5-(lat+(h1(gi)-.5)*.007)/PI);
  vec2 alt=vec2(fract(uv.x+.5),uv.y);
  vec2 dx=dFdx(uv),dy=dFdy(uv),ax=dFdx(alt),ay=dFdy(alt);
  if(abs(ax.x)+abs(ay.x)<abs(dx.x)+abs(dy.x)){dx=ax;dy=ay;}
  vec3 day=textureGrad(uDay,uv,dx,dy).rgb;
  vec3 night=textureGrad(uNight,uv,dx,dy).rgb;
  float tone=(h1(gi+7.)-.5)*.022;
  float line=(1.-smoothstep(.4,1.5,seam))*.09;
  float paper=(grain(vec2(lon*cl,lat)*150.)-.5)*.03+(grain(vec2(lon*cl,lat)*46.)-.5)*.02;

  // Lamp off: daylight from a tall window, up and to the left.
  vec3 L=normalize(vec3(-.52,.62,.68));
  float lit=smoothstep(-.55,.95,dot(n,L));
  vec3 c=day*(1.+tone+paper)-line*day;
  c*=mix(uShade,vec3(1.05),lit);
  c*=mix(1.,.82,pow(1.-n.z,3.2));
  vec3 R=vec3(2.*n.z*n.xy,2.*n.z*n.z-1.);
  vec3 wx=normalize(cross(vec3(0,1,0),L)); vec3 wy=cross(L,wx);
  vec2 w=vec2(dot(R,wx),dot(R,wy))/max(.001,dot(R,L)); w.x+=w.y*.16;
  float pane=smoothstep(.30,.27,abs(w.x))*smoothstep(.46,.43,abs(w.y))*step(0.,dot(R,L));
  pane*=smoothstep(.008,.024,abs(w.x+.02))*smoothstep(.008,.024,abs(w.y-.12));
  c=mix(c,vec3(1.),pane*(.17+.10*w.y));

  // Lamp on: the bulb hangs a little below the middle and lights the paper.
  float bulb=exp(-dot(p-vec2(.04,-.06),p-vec2(.04,-.06))*1.5);
  vec3 e=night*(1.+tone*2.+paper*1.8)-line*2.2*night;
  e*=.52+.60*bulb;
  e+=uGlow*(night+.10)*bulb*bulb*.34;
  e=1.06*e/(1.+.16*e*e);
  e*=mix(1.,.42,pow(1.-n.z,2.4));
  bg=mix(bg,mix(c,e,uLamp),a);
  }
  float halo=exp(-max(0.,r-1.)*6.)*.42+exp(-max(0.,r-1.)*2.2)*.07;
  o=vec4(bg+uGlow*halo*uLamp*(1.-a),1.);
}`;
