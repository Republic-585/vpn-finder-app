(()=>{function Q(e,t,a){return Math.min(a,Math.max(t,e))}function se(e,t,a){return e+(t-e)*a}var St=(...e)=>console.warn("[Finder TON diamond]",...e);var we=!1,ye=new Set;function Ie(){return we}function Me(e){return ye.add(e),()=>{ye.delete(e)}}function xe(e){we||(St(`Diamond falls back to its still image: ${e}`),we=!0,ye.forEach(t=>t()))}function Le(){let e,t=0,a=[];function o(){e=void 0,a=[]}function v(i){if(e===void 0||i-e>1e3){e=i,t=i+1e3,a=[];return}let u=i-e;if(e=i,i<t||(a.push(u),i-t<2e3))return;let h=bt(a);a=[],t=i,h>50&&xe(`median frame interval ${Math.round(h)} ms`)}return{track:v,reset:o}}function bt(e){let t=[...e].sort((a,o)=>a-o);return t[Math.floor(t.length/2)]}var Ne=`#version 300 es
precision highp float;
precision highp int;
#define saturate(x) clamp(x,0.0,1.0)
struct Vertex { vec4 position; vec4 normal; vec4 surface; };
struct Uniforms {
    mat4 model;
    mat4 projection;
    mat4 inverseModel;
    vec4 parameters; // time, refraction, brightness, sparkles
    vec4 viewport;   // width, height, optical plane count, unused
    vec4 sparkleShape; // main layer scale, contour morph, core scale, star glow scale
    vec4 sparkleHalo;  // circular glow scale, main face rotation, horizontal correction, visibility
    vec4 crownGradient;
    vec4 pavilionGradient;
    vec4 lightSweep; // diagonal position, environment phase, transmission, reserved
    vec4 facetProjection; // reference pitch cosine/sine, source units, projected top
    vec4 crownSweep;
    vec4 rightCrownSweep;
    vec4 leftCrownSweep;
    vec4 pavilionSweep;
    vec4 rightPavilionSweep;
    vec4 leftPavilionSweep;
    vec4 appearance; // palette identifier, reserved
    vec4 referenceCrownFlash;
    vec4 referencePavilionFlash;
};
struct Raster {
    vec4 position ;
    vec3 localPosition;
    vec3 normal;
    vec3 worldPosition;
    vec3 facetWeights; // table, crown, pavilion; interpolated across rounded edges
};
struct SparkleVertex { vec4 contours; vec4 material; };
struct SparkleRaster {
    vec4 position ;
    vec2 sourcePoint;
    float strength ;
    uint layer ;
};
struct SparkleAnchor { vec4 position; vec4 normal; };
uniform Uniforms u;
// Read the optical hull directly from uniforms. Passing this array by value
// makes mobile drivers materialize private copies for each ray query.
uniform vec4 planes[17];
uniform SparkleAnchor anchors[8];
in vec3 v_localPosition;
in vec3 v_normal;
in vec3 v_worldPosition;
in vec3 v_facetWeights;
vec3 referenceCrown(vec2 p, vec4 gradient) {
    const float stops[7] =float[7](0.0, 0.162, 0.324, 0.501, 0.667, 0.833, 1.0);
    const vec3 colors[7] =vec3[7](vec3(0.145,0.792,1.0), vec3(0.373,0.875,1.0),
        vec3(0.6,0.957,1.0), vec3(0.3,0.798,1.0), vec3(0.0,0.639,1.0),
        vec3(0.0,0.545,1.0), vec3(0.0,0.451,1.0));
    vec2 start = gradient.xy, direction = gradient.zw - start;
    float t = saturate(dot(p-start, direction) / dot(direction,direction));
    for (uint i = 1u; i < 7u; ++i) {
        if (t <= stops[i]) { return mix(colors[i-1u], colors[i], (t-stops[i-1u])/(stops[i]-stops[i-1u])); }
    }
    return colors[6];
}

vec3 lateralDepth(vec3 color, vec3 normal, float y, vec3 facetWeights,
                    float opticalLuminance) {
    float horizontalNormal = length(normal.xz);
    float side = smoothstep(0.22, 0.80, abs(normal.x) / max(horizontalNormal, 0.001));
    float shoulder = smoothstep(0.06, 0.57, y);
    float lower = smoothstep(0.12, 0.90, -y);
    float reflectedLight = smoothstep(0.28, 0.78, color.g);
    // A restrained blue-violet shadow keeps the sides distinct without
    // swallowing their cyan gradients and moving reflections.
    vec3 deepBlue = mix(vec3(0.017, 0.035, 0.90),
                          vec3(0.006, 0.11, 1.0), reflectedLight);
    vec3 sideColor = mix(deepBlue, vec3(0.22, 0.86, 1.0), shoulder * 0.69);
    sideColor = mix(sideColor, vec3(0.018, 0.39, 1.0), lower * 0.52);
    float reflectionDetail = 0.105 + opticalLuminance * 0.14
                           + smoothstep(0.70, 0.95, color.g) * 0.26;
    sideColor = mix(sideColor, color, reflectionDetail);
    float weight = side * 0.96 * (1.0 - facetWeights.x);
    return mix(color, sideColor, weight);
}

vec3 facetBarycentric(vec2 p, vec2 a, vec2 b, vec2 c) {
    vec2 v = b-a, w = c-a, q = p-a;
    float determinant = v.x*w.y - v.y*w.x;
    float y = (q.x*w.y - q.y*w.x) / determinant;
    float z = (v.x*q.y - v.y*q.x) / determinant;
    return vec3(1.0-y-z, y, z);
}

float facetCoverage(vec3 barycentric) {
    float edge = min(barycentric.x, min(barycentric.y, barycentric.z));
    float aa = max(fwidth(edge), 0.004);
    return smoothstep(-aa, aa, edge);
}

vec2 sourceFacetPoint(vec3 localPosition, vec2 outward, Uniforms u) {
    float across = dot(localPosition.xz, vec2(outward.y,-outward.x));
    float depth = dot(localPosition.xz,outward);
    float c = u.facetProjection.x, s = u.facetProjection.y;
    float y = c*localPosition.y-s*depth;
    float z = s*localPosition.y+c*depth;
    float w = u.projection[2].w*z+u.projection[3].w;
    return vec2(257.6+across/w*u.facetProjection.z,
                  103.8+(u.facetProjection.w-y/w)*u.facetProjection.z);
}

vec3 illustratedFacets(vec3 color, Raster inputData, Uniforms u) {
    vec3 localNormal = normalize((u.inverseModel * vec4(normalize(inputData.normal), 0.0)).xyz);
    // Fixed material coordinates on each broad face. The same reference camera
    // maps the authored facets and the sparkle anchors onto the current cut.
    vec2 outward = abs(localNormal.x) > abs(localNormal.z)
        ? vec2(sign(localNormal.x),0.0) : vec2(0.0,sign(localNormal.z));
    vec3 tangent = vec3(outward.y,0.0,-outward.x);
    vec2 p = sourceFacetPoint(inputData.localPosition,outward,u);
    // Fade the drawing before the diagonal facets, where the next face's
    // coordinate system takes over. No duplicated motifs along rounded edges.
    vec2 normalXZ = abs(localNormal.xz);
    float broad = 1.0-smoothstep(0.20,0.65,min(normalXZ.x,normalXZ.y)/max(max(normalXZ.x,normalXZ.y),0.0001));
    vec3 worldTangent = (u.model * vec4(tangent, 0.0)).xyz;
    vec3 n = normalize(inputData.normal);
    vec3 light = normalize(vec3(0.6*sin(u.lightSweep.y), 0.5, 1.0));
    float leftLight = pow(saturate(dot(normalize(n - worldTangent*0.38), light)), 5.0);
    float rightLight = pow(saturate(dot(normalize(n + worldTangent*0.38), light)), 5.0);
    if (inputData.facetWeights.y > 0.0) {
        // Both crown triangles meet at the same upper junction.
        const vec2 crownJunction = vec2(258.8,128.9);
        // Authored lower corners now share the same projection as the mesh.
        const vec2 crownBaseLeft = vec2(108.8,240.8);
        const vec2 crownBaseRight = vec2(406.8,240.8);
        vec3 left = facetBarycentric(p, vec2(142.1,106.3), crownJunction, crownBaseLeft);
        float leftStrength = facetCoverage(left) * (0.18 + 0.40*leftLight) * saturate(1.0-left.y);
        color = mix(color, vec3(0.79,0.988,1.0), leftStrength * inputData.facetWeights.y * broad);
        vec3 right = facetBarycentric(p, crownBaseRight, crownJunction, vec2(378.5,108.2));
        // The source is light at the left junction and dark at the right edge.
        // Use horizontal facet coordinates so the gradient turns with the gem.
        float gradient = smoothstep(crownJunction.x,crownBaseRight.x,p.x);
        vec3 tint = mix(vec3(0.28,0.83,1.0),vec3(0.025,0.43,1.0),gradient);
        tint = mix(tint,vec3(0.57,0.95,1.0),rightLight*0.24);
        color = mix(color, tint, facetCoverage(right) * 0.90 * inputData.facetWeights.y * broad);
    }
    if (inputData.facetWeights.z > 0.0) {
        // A translucent kite belongs to each broad pavilion face. Material-space
        // edges stay attached to the surface throughout a complete rotation.
        vec2 kite = vec2(dot(inputData.localPosition,tangent),inputData.localPosition.y);
        const float halfWidth = 0.245, top = -0.61, shoulder = -0.70, bottom = -1.075;
        const float upperHeight = top-shoulder, lowerHeight = shoulder-bottom;
        float upperEdge = ((top-kite.y)*halfWidth-abs(kite.x)*upperHeight)
            / length(vec2(halfWidth,upperHeight));
        float lowerEdge = ((kite.y-bottom)*halfWidth-abs(kite.x)*lowerHeight)
            / length(vec2(halfWidth,lowerHeight));
        float edge = min(upperEdge,lowerEdge);
        float aa = max(fwidth(edge),0.0015);
        float coverage = smoothstep(-aa,aa,edge);
        float illumination = saturate(dot(n,normalize(vec3(-0.65,0.5,1.0))));
        vec3 tint = mix(vec3(0.48,0.96,1.0),vec3(0.70,1.0,1.0),illumination);
        float across = saturate(0.5+kite.x/(2.0*halfWidth));
        tint *= mix(vec3(1.0),vec3(0.88,0.97,1.0),across);
        color = mix(color,tint,coverage*0.28*inputData.facetWeights.z*broad);
    }

    return color;
}

vec3 studio(vec3 d, float phase) {
    float angle = 0.85 * sin(phase);
    d.xz = vec2(cos(angle)*d.x - sin(angle)*d.z, sin(angle)*d.x + cos(angle)*d.z);
    float up = smoothstep(-0.65, 0.85, d.y);
    vec3 c = mix(vec3(0.002, 0.075, 0.88), vec3(0.19, 0.78, 1.0), up);
    float key = pow(saturate(dot(d, normalize(vec3(-0.6, 0.8, 0.7)))), 10.0);
    float stripPosition = 0.12 + 0.48 * sin(phase);
    float strip = exp(-pow((d.x + d.y * 0.42 - stripPosition) * 9.0, 2.0));
    float side = pow(saturate(dot(d, normalize(vec3(0.8, 0.2, -0.5)))), 18.0);
    c = mix(c, vec3(0.68, 0.98, 1.0), key * 0.94);
    c = mix(c, vec3(0.80, 0.99, 1.0), strip * 0.64);
    c += side * vec3(0.1, 0.3, 0.38);
    return c;
}

vec2 facetEdgeRoll(vec2 p, vec2 a, vec2 b) {
    vec2 segment = b-a;
    float edgeLength = length(segment);
    vec2 along = segment/edgeLength;
    vec2 across = vec2(-along.y,along.x);
    float distance = dot(p-a,across);
    float progress = dot(p-a,along);
    float width = max(1.6,fwidth(distance));
    float q = distance/width;
    float ends = smoothstep(0.0,5.0,progress)*(1.0-smoothstep(edgeLength-5.0,edgeLength,progress));
    return across*(q*exp(-q*q)*0.22*ends);
}

vec3 polishedNormal(Raster inputData, vec3 localNormal, Uniforms u) {
    // Only the two surface crown diagonals get this tiny optical fillet.
    // The actual outline and the internal optical hull stay unchanged.
    if (inputData.facetWeights.y <= 0.0) { return normalize(inputData.normal); }
    vec2 outward = abs(localNormal.x) > abs(localNormal.z)
        ? vec2(sign(localNormal.x),0.0) : vec2(0.0,sign(localNormal.z));
    vec2 normalXZ = abs(localNormal.xz);
    float broad = 1.0-smoothstep(0.20,0.65,min(normalXZ.x,normalXZ.y)/max(max(normalXZ.x,normalXZ.y),0.0001));
    vec2 p = sourceFacetPoint(inputData.localPosition,outward,u);
    vec2 roll = facetEdgeRoll(p,vec2(258.8,128.9),vec2(108.8,240.8))
                + facetEdgeRoll(p,vec2(258.8,128.9),vec2(406.8,240.8));
    vec3 across = vec3(outward.y,0.0,-outward.x);
    vec3 up = normalize(cross(localNormal,across));
    vec3 normal = normalize(localNormal-(across*roll.x-up*roll.y)*broad*inputData.facetWeights.y);
    return normalize((u.model*vec4(normal,0.0)).xyz);
}

float studioPanel(vec3 reflected, vec3 direction, vec2 size) {
    float alignment = dot(reflected,direction);
    vec3 horizontal = normalize(cross(vec3(0.0,1.0,0.0),direction));
    vec3 vertical = cross(direction,horizontal);
    vec2 point = vec2(dot(reflected,horizontal),dot(reflected,vertical))/max(alignment,0.15);
    // Filter the narrow reflection at small sizes and grazing angles.
    vec2 dx = dFdx(point), dy = dFdy(point);
    vec2 variance = size*size+dx*dx+dy*dy;
    float energy = size.x*size.y/sqrt(variance.x*variance.y);
    return exp(-dot(point*point,1.0/variance))*energy*smoothstep(0.15,0.40,alignment);
}

vec3 surfaceFinish(vec3 color, vec3 normal, vec3 view, Uniforms u) {
    vec3 reflected = reflect(-view,normal);
    float phase = u.lightSweep.y;
    float key = studioPanel(reflected,normalize(vec3(-0.36+0.14*sin(phase),0.90,0.72)),vec2(0.16,0.48));
    float rim = studioPanel(reflected,normalize(vec3(0.72,-0.52+0.10*cos(phase),0.18)),vec2(0.10,0.60));
    float fresnel = pow(1.0-saturate(dot(normal,view)),4.0);
    float strength = key*(0.35+0.35*fresnel)+rim*(0.16+0.30*fresnel);
    return mix(color,vec3(0.87,0.99,1.0),strength);
}

// The optical hull always has 17 planes. Constant indices avoid the expensive
// dynamically indexed uniform loop on mobile GPUs, without changing ray math.

void exitPlane(vec4 plane, vec3 origin, vec3 ray, inout float nearest,
               inout float second, inout vec3 normal, inout vec3 secondNormal) {
    float denominator = dot(plane.xyz, ray);
    if (denominator > 0.0001) {
        float t = -(dot(plane.xyz, origin) + plane.w) / denominator;
        if (t > 0.001 && t < nearest) {
            second = nearest; secondNormal = normal;
            nearest = t; normal = plane.xyz;
        } else if (t > 0.001 && t < second) {
            second = t; secondNormal = plane.xyz;
        }
    }
}

float nearestExit(vec3 origin, vec3 ray, inout vec3 normal) {
    float nearest = 1e5;
    float second = 1e5;
    vec3 secondNormal = normal;
#define TEST_EXIT(I) exitPlane(planes[I], origin, ray, nearest, second, normal, secondNormal);
    TEST_EXIT(0u) TEST_EXIT(1u) TEST_EXIT(2u) TEST_EXIT(3u) TEST_EXIT(4u) TEST_EXIT(5u)
    TEST_EXIT(6u) TEST_EXIT(7u) TEST_EXIT(8u) TEST_EXIT(9u) TEST_EXIT(10u) TEST_EXIT(11u)
    TEST_EXIT(12u) TEST_EXIT(13u) TEST_EXIT(14u) TEST_EXIT(15u) TEST_EXIT(16u)
#undef TEST_EXIT
    if (second < 1e5) {
        // The optical hull inherits a tiny edge fillet. This also filters its
        // reflected boundaries when they become thinner than a screen pixel.
        float width = max(0.008,min(0.035,fwidth(second-nearest)));
        float blend = 0.5*(1.0-smoothstep(0.0,width,second-nearest));
        normal = normalize(mix(normal,secondNormal,blend));
    }
    return nearest;
}

vec4 oppositeFacets(vec3 p, vec3 ray, Uniforms u) {
    vec3 origin = p + ray*0.004;
    vec3 normal = vec3(0.0,1.0,0.0);
    float distance = nearestExit(origin,ray,normal);
    if (distance > 100.0 || normal.y > 0.95) { return vec4(0.0); }
    vec3 hit = origin + ray*distance;
    vec3 worldNormal = (u.model*vec4(normal,0.0)).xyz;
    vec3 tangent = normalize(vec3(normal.z+0.00001,0.0,-normal.x));
    float across = dot(hit,tangent);
    vec2 authored = vec2(across*225.8, (normal.y > 0.0 ? 0.3065-hit.y : -0.54-hit.y)*239.0);
    vec3 color;
    if (normal.y > 0.0) {
        color = referenceCrown(authored,u.crownGradient);
        float response = pow(saturate(dot(worldNormal, normalize(vec3(0.7*sin(u.lightSweep.y),0.55,-1.0)))),4.0);
        color = mix(color*vec3(0.45,0.70,0.98), vec3(0.60,0.94,1.0), response*0.55);
    } else {
        // The pavilion is one connected eight-facet hull. Looking through its
        // front reveals the actual opposite facet, without view-switched motifs.
        vec3 reflected = normalize((u.model*vec4(reflect(ray,normal),0.0)).xyz);
        vec3 environment = studio(reflected,u.lightSweep.y);
        float response = pow(saturate(dot(worldNormal,normalize(vec3(-0.4,-0.55,-1.0)))),2.0);
        color = mix(vec3(0.012,0.38,1.0),vec3(0.27,0.94,1.0),response*0.65+environment.g*0.35);
        color = mix(color,environment,0.28);
        float panel = studioPanel(reflected,normalize(vec3(-0.36,0.90,0.72)),vec2(0.20,0.52));
        color = mix(color,vec3(0.72,0.98,1.0),panel*0.48);
    }
    float coverage = smoothstep(0.03,0.35,distance) * exp(-distance*0.16);
    return vec4(color,coverage);
}

float sourceBand(vec2 p, vec4 gradient) {
    vec2 direction = gradient.zw-gradient.xy;
    float t = dot(p-gradient.xy,direction)/dot(direction,direction);
    return saturate(1.0-abs(t-0.49)/0.49);
}

float facetSweep(Raster inputData, vec3 localNormal, Uniforms u) {
    vec3 tangent = normalize(vec3(localNormal.z+0.00001,0.0,-localNormal.x));
    float across = dot(inputData.localPosition,tangent)*225.8;
    float side = smoothstep(0.20,0.50,abs(normalize(inputData.normal).x));
    bool right = inputData.normal.x > 0.0;
    vec4 crown = mix(u.crownSweep, right ? u.rightCrownSweep : u.leftCrownSweep, side);
    vec4 pavilion = mix(u.pavilionSweep, right ? u.rightPavilionSweep : u.leftPavilionSweep, side);
    return sourceBand(vec2(across,(0.3065-inputData.localPosition.y)*239.0),crown)*inputData.facetWeights.y
         + sourceBand(vec2(across,(-0.54-inputData.localPosition.y)*235.0),pavilion)*inputData.facetWeights.z;
}

vec3 internalEnvironment(vec3 position, vec3 direction, float pavilion, Uniforms u) {
    vec3 worldPosition = (u.model*vec4(position,1.0)).xyz;
    vec3 worldDirection = normalize((u.model*vec4(direction,0.0)).xyz);
    // A finite studio gives each reflected facet a spatial gradient, rather
    // than a flat swatch. The lights and the optical hull share one 3D space.
    float along = dot(worldPosition,worldDirection);
    float distance = -along+sqrt(max(0.0,along*along+3.2*3.2-dot(worldPosition,worldPosition)));
    vec3 sampleValue = normalize(worldPosition+worldDirection*distance);
    if (pavilion <= 0.0) { return studio(sampleValue,u.lightSweep.y); }
    // Keep a uniform blue surround below the crown. A bright upper hemisphere
    // reflected inputData the pavilion reads as a filled tip with a horizontal meniscus.
    // Narrow studio panels retain moving reflections without filling whole facets.
    float phase = u.lightSweep.y;
    float key = studioPanel(sampleValue,normalize(vec3(-0.12+0.035*sin(phase),-0.60,0.79)),vec2(0.055,0.52));
    float rim = studioPanel(sampleValue,normalize(vec3(0.12,0.75+0.035*cos(phase),-0.65)),vec2(0.055,0.50));
    vec3 lower = mix(vec3(0.015,0.41,1.0),vec3(0.58,0.94,1.0),key*0.95);
    lower = mix(lower,vec3(0.24,0.78,1.0),rim*0.82);
    return pavilion < 1.0 ? mix(studio(sampleValue,u.lightSweep.y),lower,pavilion) : lower;
}

float reflectionTriangle(vec3 origin, vec3 ray, vec3 a, vec3 b, vec3 c,
                         out vec3 coordinates) {
    vec3 ab = b-a, ac = c-a, crossRay = cross(ray,ac);
    float determinant = dot(ab,crossRay);
    if (abs(determinant) < 0.00001) { return 1e5; }
    vec3 offset = origin-a;
    float u = dot(offset,crossRay)/determinant;
    vec3 q = cross(offset,ab);
    float v = dot(ray,q)/determinant;
    float t = dot(ac,q)/determinant;
    coordinates = vec3(1.0-u-v,u,v);
    return min(min(coordinates.x,coordinates.y),coordinates.z) >= 0.0 && t > 0.001 ? t : 1e5;
}

vec3 pavilionReflections(vec3 color, vec3 origin, vec3 ray, Uniforms u) {
    if (u.parameters.y <= 0.0) { return color; }
    const vec2 ring[8] =vec2[8](vec2(0.0,1.0),vec2(0.70710678,0.70710678),
        vec2(1.0,0.0),vec2(0.70710678,-0.70710678),vec2(0.0,-1.0),
        vec2(-0.70710678,-0.70710678),vec2(-1.0,0.0),vec2(-0.70710678,0.70710678));
    // One convex fan of reflected facets, shared by every camera orientation.
    // Clip the whole volume so adjoining facets never acquire dark seams.
    const vec3 top = vec3(0.0,-0.28,0.0), tip = vec3(0.0,-1.06,0.0);
    float entry = 0.0, exit = 1e5;
    vec3 entryNormal = vec3(0.0,1.0,0.0);
    vec3 worldRay = normalize((u.model*vec4(ray,0.0)).xyz);
    vec3 illumination = normalize(vec3(-0.55,0.65,1.0));
    vec3 sideColor = vec3(0.0);
    float sideWeight = 0.0;
    vec3 veilColor = vec3(0.0);
    float veilWeight = 0.0;
    for (uint i = 0u; i < 8u; ++i) {
        vec2 current = ring[i], next = ring[(i+1u)%8u];
        vec3 a = vec3(current.x*0.28,-0.68,current.y*0.28);
        vec3 b = vec3(next.x*0.28,-0.68,next.y*0.28);
        for (uint part = 0u; part < 2u; ++part) {
            vec3 peak = part == 0u ? top : tip;
            vec3 n = normalize(cross(a-peak,b-peak));
            if (dot(n,(a+b+peak)/3.0-vec3(0.0,-0.68,0.0)) < 0.0) { n = -n; }
            float denominator = dot(n,ray);
            float side = dot(n,origin-peak);
            if (abs(denominator) < 0.00001) {
                if (side > 0.0) { exit = -1.0; }
            } else {
                float t = -side/denominator;
                if (denominator < 0.0 && t > entry) { entry = t; entryNormal = n; }
                if (denominator > 0.0) { exit = min(exit,t); }
            }
        }
        vec3 radial = vec3(current.x,0.0,current.y);
        vec3 tangent = vec3(current.y,0.0,-current.x);
        // Broad, low-contrast echoes of the crown stretch through the volume
        // towards the same lower junction. Adjacent planes meet without dark gaps.
        // Continue the same planes above the girdle so their top fade stays
        // hidden behind the crown, including the deeper, opposite reflections.
        const float upperY = 0.20;
        const float extension = (upperY+0.12)/0.65;
        const float upperRadius = 0.64+(0.64-0.19)*extension;
        const float upperWidth = 0.265097+(0.265097-0.078701)*extension;
        vec3 upperLeft = radial*upperRadius - tangent*upperWidth + vec3(0.0,upperY,0.0);
        vec3 upperRight = radial*upperRadius + tangent*upperWidth + vec3(0.0,upperY,0.0);
        vec3 lowerLeft = radial*0.19 - tangent*0.078701 + vec3(0.0,-0.77,0.0);
        vec3 lowerRight = radial*0.19 + tangent*0.078701 + vec3(0.0,-0.77,0.0);
        vec3 ribbonCoordinates;
        float ribbon = reflectionTriangle(origin,ray,upperLeft,upperRight,lowerLeft,ribbonCoordinates);
        if (ribbon > 100.0) {
            ribbon = reflectionTriangle(origin,ray,upperRight,lowerRight,lowerLeft,ribbonCoordinates);
        }
        if (ribbon < 100.0) {
            vec3 hit = origin+ray*ribbon;
            float depth = (-0.12-hit.y)/0.65;
            float across = dot(hit,tangent);
            float right = mix(0.265097,0.078701,depth), left = -right;
            vec3 worldRadial = normalize((u.model*vec4(radial,0.0)).xyz);
            float facing = saturate(-dot(worldRadial,worldRay));
            float fade = smoothstep(0.0,0.065,upperY-hit.y)*(1.0-smoothstep(0.70,1.0,depth));
            float opacity = fade*(0.16+0.84*facing);
            float light = saturate(0.5+0.5*dot(worldRadial,illumination));
            // Broad reflected facets fill the middle with restrained diagonal
            // changes inputData tone, expressed inputData the fixed plane's own coordinates.
            float acrossPlane = saturate((across-left)/(right-left));
            float diagonal = smoothstep(-0.045,0.045,acrossPlane-0.35-depth*0.55);
            float middle = smoothstep(0.12,0.24,depth)*(1.0-smoothstep(0.50,0.64,depth));
            vec3 tint = mix(vec3(0.015,0.56,1.0),vec3(0.33,0.97,1.0),light);
            tint = mix(tint,vec3(0.42,0.97,1.0),middle*(0.32-0.20*diagonal));
            tint = mix(tint,vec3(0.015,0.46,1.0),diagonal*0.24);
            veilColor += tint*opacity;
            veilWeight += opacity;
        }
        vec3 aSide = radial*0.72 + tangent*0.055 + vec3(0.0,-0.30,0.0);
        vec3 bSide = radial*0.49 - tangent*0.105 + vec3(0.0,-0.60,0.0);
        vec3 cSide = radial*0.15 + tangent*0.020 + vec3(0.0,-0.93,0.0);
        vec3 coordinates;
        float t = reflectionTriangle(origin,ray,aSide,bSide,cSide,coordinates);
        if (t < 100.0) {
            vec3 worldRadial = normalize((u.model*vec4(radial,0.0)).xyz);
            // Long glints read at the sides; a front-facing sector must not
            // become an opaque needle inputData the middle of the stone.
            float sideFacing = 1.0-abs(dot(worldRadial,worldRay));
            float edge = min(coordinates.y,coordinates.z);
            float opacity = smoothstep(0.20,0.75,sideFacing)
                * smoothstep(0.0,0.085,edge) * smoothstep(0.0,0.035,coordinates.x);
            float light = 0.5+0.5*dot(worldRadial,illumination);
            vec3 tint = mix(vec3(0.16,0.80,1.0),vec3(0.85,1.0,1.0),light);
            sideColor += tint*opacity;
            sideWeight += opacity;
        }
    }
    float strength = saturate(u.parameters.y/0.72);
    if (veilWeight > 0.0) {
        color = mix(color,veilColor/veilWeight,(1.0-exp(-veilWeight*0.46))*strength);
    }
    if (sideWeight > 0.0) {
        color = mix(color,sideColor/sideWeight,(1.0-exp(-sideWeight*1.4))*strength);
    }
    {
        // studioPanel uses screen derivatives. Evaluate it on both sides of the
        // hull boundary; divergent execution produces dotted edges on Adreno.
        vec3 hit = origin+ray*entry;
        vec3 worldNormal = normalize((u.model*vec4(entryNormal,0.0)).xyz);
        float light = saturate(dot(worldNormal,normalize(vec3(-0.65,0.15,1.0))));
        float gleam = studioPanel(reflect(worldRay,worldNormal),
            normalize(vec3(-0.35+0.15*sin(u.lightSweep.y),0.60,0.75)),vec2(0.25,0.65));
        vec3 tint = mix(vec3(0.025,0.54,1.0),vec3(0.40,0.92,1.0),light);
        tint = mix(tint,vec3(0.72,0.99,1.0),gleam*0.16);
        float thickness = smoothstep(0.0,0.18,exit-entry);
        float fade = smoothstep(-1.07,-0.93,hit.y);
        color = mix(color,tint,0.28*thickness*fade*strength*(entry < exit ? 1.0 : 0.0));
    }
    return color;
}

vec3 interior(vec3 p, vec3 direction, float pavilion, Uniforms u) {
    vec3 accumulated = vec3(0.0);
    float weight = 0.60;
    vec3 origin = p + direction * 0.004;
    for (uint bounce = 0u; bounce < 2u; ++bounce) {
        vec3 n = vec3(0.0, 1.0, 0.0);
        float distance = nearestExit(origin, direction, n);
        if (distance > 100.0) { break; }
        vec3 hit = origin + direction * distance;
        vec3 outgoing = refract(direction, -n, 1.62);
        vec3 reflection = reflect(direction, n);
        vec3 color = internalEnvironment(hit,reflection,pavilion,u);
        if (dot(outgoing,outgoing) > 0.01) {
            // Fresnel approaches total internal reflection continuously; a hard
            // switch between the two rays made whole patches change abruptly.
            float incident = saturate(dot(direction,n));
            float transmitted = saturate(dot(outgoing,n));
            float rs = (1.62*incident-transmitted)/(1.62*incident+transmitted);
            float rp = (incident-1.62*transmitted)/(incident+1.62*transmitted);
            float reflectance = 0.5*(rs*rs+rp*rp);
            color = mix(internalEnvironment(hit,outgoing,pavilion,u),color,reflectance);
        }
        color *= exp(-vec3(0.30, 0.07, 0.006) * distance);
        accumulated += weight * color;
        weight *= 0.52;
        direction = reflection;
        origin = hit + direction * 0.004;
    }
    return accumulated;
}

vec3 materialPalette(vec3 color, vec3 facetWeights, uint appearance) {
    switch (appearance) {
        case 1u: {
            // Keep the authored icy blue inputData the middle values: interpolating
            // directly to white desaturates the crown into a cold grey.
            float tone = smoothstep(0.0,0.92,saturate(dot(color.rg,vec2(0.22,0.78))));
            vec3 shadow = mix(vec3(0.63,0.77,0.95),vec3(0.733,0.859,1.0),facetWeights.y*0.25);
            const vec3 ice = vec3(207.0,241.0,253.0) / 255.0; // #cff1fd
            vec3 upper = mix(shadow,ice,smoothstep(0.0,0.62,tone));
            upper = mix(upper,vec3(1.0),smoothstep(0.58,1.0,tone)*0.92);
            // Lift the pavilion while retaining a distinct shadow range below
            // the white crown, with a little more blue inputData its lighter facets.
            vec3 lower = mix(vec3(0.59,0.71,0.865),vec3(0.96,0.985,1.0),pow(tone,1.10));
            return mix(upper,lower,facetWeights.z);
        }
        case 2u: {
            float tone = smoothstep(0.035,0.90,saturate(dot(color.rg,vec2(0.20,0.80))));
            vec3 cool = mix(vec3(0.025,0.29,0.83),vec3(0.38,0.78,1.0),smoothstep(0.0,0.65,tone));
            vec3 upper = mix(cool,vec3(0.94,0.99,1.0),smoothstep(0.45,1.0,tone));
            vec3 lower = mix(vec3(0.025,0.34,0.92),vec3(0.90,0.99,1.0),pow(tone,2.35));
            return mix(upper,lower,facetWeights.z);
        }
        default: return color;
    }
}

void glowPlane(vec4 plane, vec3 position, vec3 ray, vec3 localNormal,
               inout float planeAlignment, inout float thickness) {
    planeAlignment = max(planeAlignment,dot(plane.xyz,localNormal));
    float denominator = dot(plane.xyz,ray);
    if (denominator > 0.0001) {
        float exit = -(dot(plane.xyz,position)+plane.w) / denominator;
        thickness = min(thickness,max(0.0,exit));
    }
}

vec3 coolInnerGlow(vec3 color, vec3 position, vec3 ray, vec3 normal, vec3 localNormal, vec3 view,
                     Uniforms u) {
    // Thin parts transmit a white light band into the stone. The optical chord
    // follows the 3D cut under every rotation, without expanding the silhouette.
    float thickness = 1e5;
    float planeAlignment = 0.0;
#define TEST_GLOW(I) glowPlane(planes[I], position, ray, localNormal, planeAlignment, thickness);
    TEST_GLOW(0u) TEST_GLOW(1u) TEST_GLOW(2u) TEST_GLOW(3u) TEST_GLOW(4u) TEST_GLOW(5u)
    TEST_GLOW(6u) TEST_GLOW(7u) TEST_GLOW(8u) TEST_GLOW(9u) TEST_GLOW(10u) TEST_GLOW(11u)
    TEST_GLOW(12u) TEST_GLOW(13u) TEST_GLOW(14u) TEST_GLOW(15u) TEST_GLOW(16u)
#undef TEST_GLOW
    // Scale the penetration with the taper: the tip gets a narrow rim,
    // rather than filling with a solid white pool as its whole depth shrinks.
    float crossSection = clamp((position.y+1.09)/0.98,0.07,1.0);
    float inner = 1.0-smoothstep(0.01,0.80*crossSection,thickness);
    float grazing = 1.0-saturate(dot(normal,view));
    float roundedEdge = smoothstep(0.0015,0.028,1.0-planeAlignment);
    float bevel = pow(grazing,3.0);
    float glow = saturate(inner*0.85 + bevel*0.85 + roundedEdge*smoothstep(0.18,0.80,grazing));
    return mix(color,vec3(0.96,1.0,1.0),glow);
}

vec4 diamondSurface(Raster inputData, Uniforms u) {
    vec3 n = normalize(inputData.normal);
    float cameraDistance = -u.projection[3].w / u.projection[2].w;
    vec3 view = normalize(vec3(0.0, 0.0, cameraDistance) - inputData.worldPosition);
    vec3 localView = (u.inverseModel * vec4(-view, 0.0)).xyz;
    vec3 localNormal = normalize((u.inverseModel * vec4(n, 0.0)).xyz);
    vec3 transmitted = refract(localView, localNormal, 1.0 / 1.62);
    // Zero internal bounces on every device; retain the existing material mapping.
    vec3 optical = vec3(0.0);
    vec3 reflection = studio(reflect(-view, n), u.lightSweep.y);
    float fresnel = 0.08 + 0.46 * pow(1.0 - saturate(dot(n, view)), 4.0);

    float height = saturate((inputData.localPosition.y + 1.05) / 1.65);
    float key = saturate(dot(n, normalize(vec3(-0.65, 0.85, 1.0))));
    float left = saturate(0.52 - inputData.worldPosition.x * 0.43);
    vec3 blue = vec3(0.008, 0.22, 1.0);
    vec3 cyan = vec3(0.29, 0.87, 1.0);
    vec3 body = mix(blue, cyan, saturate(key * 0.60 + left * 0.38));
    float verticalBand = mix(0.5 + 0.5 * sin(height * 18.0 + n.x * 3.0),1.0,inputData.facetWeights.z);
    body *= mix(vec3(0.24, 0.48, 0.96), vec3(1.0), verticalBand * 0.5 + 0.5);
    float opticalLuminance = smoothstep(0.25, 0.85, optical.g);
    // Give the pavilion a cyan body tone without changing reflection contrast
    // or the subdued lower motif. Crown and table keep their existing palette.
    vec3 opticalShadow = mix(vec3(0.005,0.13,1.0),vec3(0.015,0.36,1.0),inputData.facetWeights.z);
    vec3 opticalLight = mix(vec3(0.58,0.97,1.0),vec3(0.45,0.99,1.0),inputData.facetWeights.z);
    optical = mix(opticalShadow,opticalLight,opticalLuminance);
    float opticalWeight = u.parameters.y * mix(0.90, 0.08, inputData.facetWeights.y);
    vec3 color = mix(body, optical, opticalWeight);
    color = mix(color, reflection, fresnel);

    float crownGlow = smoothstep(0.10, 0.60, inputData.localPosition.y) * left;
    color = mix(color, vec3(0.70, 0.99, 1.0), crownGlow * 0.58);
    float crownLight = pow(saturate(dot(n, normalize(vec3(-0.38, 0.55, 1.0)))), 9.0);
    crownLight *= smoothstep(-0.03, 0.28, inputData.localPosition.y);
    color = mix(color, vec3(0.65, 0.98, 1.0), crownLight * 0.35);
    vec3 facetBase = color;
    if (inputData.facetWeights.y > 0.0) {
        float softbox = exp(-pow((inputData.worldPosition.x + 0.42) * 1.6, 2.0)
                           -pow((inputData.worldPosition.y - 0.32) * 2.2, 2.0));
        color = mix(color, vec3(0.71, 0.99, 1.0), softbox * crownLight * 0.36);
        float shadow = pow(saturate(1.0 - key), 1.4);
        color = mix(color, vec3(0.015, 0.08, 1.0), shadow * 0.7);
        vec3 tangent = normalize(vec3(localNormal.z, 0.0, -localNormal.x));
        vec2 authoredPosition = vec2(dot(inputData.localPosition, tangent) * 225.8 + n.x * 65.0,
                                         (0.3065 - inputData.localPosition.y) * 244.0);
        color = mix(referenceCrown(authoredPosition, u.crownGradient), color, 0.28);
        color = mix(facetBase, color, inputData.facetWeights.y);
    }
    if (inputData.facetWeights.z > 0.0) {
        color = mix(color,mix(vec3(0.008,0.32,1.0),optical,0.86),inputData.facetWeights.z*u.parameters.y);
    }
    float facetFlash = smoothstep(0.20, 0.78, opticalLuminance);
    float flashWeight = mix(0.24,0.08,inputData.facetWeights.y);
    color *= mix(vec3(1.0),mix(vec3(0.76, 0.82, 0.99), vec3(1.0), facetFlash),flashWeight);
    color = mix(color, vec3(0.66, 0.98, 1.0), pow(facetFlash, 2.0) * 0.24 * flashWeight);
    color = lateralDepth(color, n, inputData.localPosition.y, inputData.facetWeights, opticalLuminance);
    color = mix(color,optical,inputData.facetWeights.z*u.parameters.y*0.48);
    color = mix(color,body,inputData.facetWeights.z*pow(saturate(n.z),2.0)*0.32);
    vec3 rearRay = normalize(mix(localView,transmitted,mix(0.68,0.18,inputData.facetWeights.y)));
    // Disable the opposite-face ray independently of the lower-facet reflections.
    vec4 rear = vec4(0.0);
    float transmission = mix(0.34,0.12+u.lightSweep.z*0.65,inputData.facetWeights.y) * u.parameters.y;
    float facing = smoothstep(0.12,0.65,n.z);
    color = mix(color,rear.rgb,rear.a*transmission*facing*mix(1.0,0.12,inputData.facetWeights.y));
    if (inputData.facetWeights.z > 0.0) {
        vec3 detailRay = normalize(mix(localView,transmitted,0.16));
        color = mix(color,pavilionReflections(color,inputData.localPosition,detailRay,u),inputData.facetWeights.z);
    }
    float tipGlow = pow(saturate((-inputData.localPosition.y - 0.55) / 0.50), 2.0);
    color = mix(color, vec3(0.57, 0.96, 1.0), tipGlow * 0.20);
    // A shallow, translucent image of the table, like Layer 36.0 inputData Lottie.
    // Its optical footprint is smaller than the rounded outer shoulder.
    vec3 tableRay = localView;
    tableRay.y *= 0.72;
    if (tableRay.y > 0.001) {
        float tableHeight = -planes[0].w / planes[0].y;
        float distance = (tableHeight-inputData.localPosition.y)/tableRay.y;
        vec2 hit = (inputData.localPosition + tableRay*distance).xz;
        const float extent = 0.632;
        const float corner = 0.285;
        vec2 q = abs(hit);
        float edge = max(max(q.x,q.y)-extent, (q.x+q.y-extent-corner)*0.70710678);
        float aa = max(fwidth(edge),0.001);
        float coverage = 1.0-smoothstep(-aa,aa,edge);
        vec2 direction = tableRay.xz / max(length(tableRay.xz),0.0001);
        float depth = saturate(0.5+dot(hit,direction)/(2.0*extent));
        // Source opacity: 80.0% group opacity times a 49...65% fill gradient.
        float opacity = mix(0.39,0.52,depth);
        color = mix(color,vec3(0.765,0.988,1.0),coverage*opacity
                    *saturate(u.parameters.y/0.72)*inputData.facetWeights.y);
    }
    color = illustratedFacets(color, inputData, u);
    color = mix(color, vec3(0.63, 0.96, 1.0), 0.58 * inputData.facetWeights.x);
    float sweep = facetSweep(inputData,localNormal,u);
    float sweepCore = smoothstep(0.35,1.0,sweep);
    color = mix(color,vec3(0.592,0.953,1.0),sweep*0.20+sweepCore*sweepCore*0.62);
    color = surfaceFinish(color,polishedNormal(inputData,localNormal,u),view,u);
    color = materialPalette(color,inputData.facetWeights,uint(u.appearance.x));
    if (uint(u.appearance.x) == 2u) {
        color = coolInnerGlow(color,inputData.localPosition,localView,n,localNormal,view,u);
    }
    if (uint(u.appearance.x) == 1u) {
        // Source facet flashes stay on the physical front/side planes, including
        // their rounded transitions. They never become screen-space overlays.
        vec2 direction = normalize(localNormal.xz + vec2(0.0,0.00001));
        float side = smoothstep(0.18,0.65,abs(direction.x));
        float front = smoothstep(0.02,0.32,direction.y);
        vec3 regions = vec3(1.0-side, side*step(0.0,direction.x), side*(1.0-step(0.0,direction.x))) * front;
        float alpha = dot(regions,u.referenceCrownFlash.xyz)*inputData.facetWeights.y
                    + dot(regions,u.referencePavilionFlash.xyz)*inputData.facetWeights.z;
        float referenceFacing = smoothstep(0.0,0.2,(u.model * vec4(0.0,0.0,1.0,0.0)).z);
        color = mix(color,vec3(1.0),alpha*referenceFacing);
    }
    float whiten = u.appearance.y;
    if (whiten > 0.0) {
        float w = pow(whiten, 0.7);
        float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
        float lift = smoothstep(0.32, 0.62, luma);
        vec3 glass = mix(vec3(0.07, 0.33, 0.95), vec3(1.0), lift);
        float rim = pow(1.0 - saturate(abs(n.z)), 2.2);
        glass = mix(glass, vec3(1.0), rim * 0.8);
        float seam = saturate(length(fwidth(n)) * 5.5);
        glass = mix(glass, vec3(1.0), seam * 0.85);
        glass = max(glass, vec3(smoothstep(0.62, 0.95, luma)));
        color = mix(color, glass, w);
        float alpha = mix(1.0, mix(0.34, 0.94, max(lift, max(rim, seam))), w);
        return vec4(saturate(color * u.parameters.z) * alpha, alpha);
    }
    return vec4(saturate(color * u.parameters.z), 1.0);
}

out vec4 fragColor;

void main(){
Raster inputData;
inputData.localPosition=v_localPosition;
inputData.normal=v_normal;
inputData.worldPosition=v_worldPosition;
inputData.facetWeights=v_facetWeights;

    fragColor = diamondSurface(inputData, u);

}
`;var We=`#version 300 es
precision highp float;
precision highp int;
#define saturate(x) clamp(x,0.0,1.0)
struct Vertex { vec4 position; vec4 normal; vec4 surface; };
struct Uniforms {
    mat4 model;
    mat4 projection;
    mat4 inverseModel;
    vec4 parameters; // time, refraction, brightness, sparkles
    vec4 viewport;   // width, height, optical plane count, unused
    vec4 sparkleShape; // main layer scale, contour morph, core scale, star glow scale
    vec4 sparkleHalo;  // circular glow scale, main face rotation, horizontal correction, visibility
    vec4 crownGradient;
    vec4 pavilionGradient;
    vec4 lightSweep; // diagonal position, environment phase, transmission, reserved
    vec4 facetProjection; // reference pitch cosine/sine, source units, projected top
    vec4 crownSweep;
    vec4 rightCrownSweep;
    vec4 leftCrownSweep;
    vec4 pavilionSweep;
    vec4 rightPavilionSweep;
    vec4 leftPavilionSweep;
    vec4 appearance; // palette identifier, reserved
    vec4 referenceCrownFlash;
    vec4 referencePavilionFlash;
};
struct Raster {
    vec4 position ;
    vec3 localPosition;
    vec3 normal;
    vec3 worldPosition;
    vec3 facetWeights; // table, crown, pavilion; interpolated across rounded edges
};
struct SparkleVertex { vec4 contours; vec4 material; };
struct SparkleRaster {
    vec4 position ;
    vec2 sourcePoint;
    float strength ;
    uint layer ;
};
struct SparkleAnchor { vec4 position; vec4 normal; };
uniform Uniforms u;
uniform vec4 planes[17];
uniform SparkleAnchor anchors[8];
out vec3 v_localPosition;
out vec3 v_normal;
out vec3 v_worldPosition;
out vec3 v_facetWeights;
layout(location=0) in vec4 a_position; layout(location=1) in vec4 a_normal; layout(location=2) in vec4 a_surface;

void main(){

    Vertex v = Vertex(a_position,a_normal,a_surface);
    vec4 world = u.model * v.position;
    Raster result;
    result.position = u.projection * world;
    result.localPosition = v.position.xyz;
    result.normal = normalize((u.model * v.normal).xyz);
    result.worldPosition = world.xyz;
    result.facetWeights = v.surface.z == 3.0 ? vec3(v.surface.xy, 1.0-v.surface.x-v.surface.y)
        : vec3(v.surface.z == 0.0, v.surface.z == 1.0, v.surface.z == 2.0);
    gl_Position=result.position; gl_Position.z=gl_Position.z*2.0-gl_Position.w;
v_localPosition=result.localPosition;
v_normal=result.normal;
v_worldPosition=result.worldPosition;
v_facetWeights=result.facetWeights;

}
`;var ke=`#version 300 es
precision highp float;
precision highp int;
#define saturate(x) clamp(x,0.0,1.0)
struct Vertex { vec4 position; vec4 normal; vec4 surface; };
struct Uniforms {
    mat4 model;
    mat4 projection;
    mat4 inverseModel;
    vec4 parameters; // time, refraction, brightness, sparkles
    vec4 viewport;   // width, height, optical plane count, unused
    vec4 sparkleShape; // main layer scale, contour morph, core scale, star glow scale
    vec4 sparkleHalo;  // circular glow scale, main face rotation, horizontal correction, visibility
    vec4 crownGradient;
    vec4 pavilionGradient;
    vec4 lightSweep; // diagonal position, environment phase, transmission, reserved
    vec4 facetProjection; // reference pitch cosine/sine, source units, projected top
    vec4 crownSweep;
    vec4 rightCrownSweep;
    vec4 leftCrownSweep;
    vec4 pavilionSweep;
    vec4 rightPavilionSweep;
    vec4 leftPavilionSweep;
    vec4 appearance; // palette identifier, reserved
    vec4 referenceCrownFlash;
    vec4 referencePavilionFlash;
};
struct Raster {
    vec4 position ;
    vec3 localPosition;
    vec3 normal;
    vec3 worldPosition;
    vec3 facetWeights; // table, crown, pavilion; interpolated across rounded edges
};
struct SparkleVertex { vec4 contours; vec4 material; };
struct SparkleRaster {
    vec4 position ;
    vec2 sourcePoint;
    float strength ;
    uint layer ;
};
struct SparkleAnchor { vec4 position; vec4 normal; };
uniform Uniforms u;
uniform vec4 planes[17];
uniform SparkleAnchor anchors[8];
in vec2 v_sourcePoint;
flat in float v_strength;
flat in uint v_layer;
float radialOpacity(float radius, float first, float middle) {
    if (radius <= first) { return 1.0; }
    if (radius <= middle) { return mix(1.0, 0.5, (radius-first)/(middle-first)); }
    return 0.5 * saturate((1.0-radius)/(1.0-middle));
}

out vec4 fragColor;

void main(){
SparkleRaster inputData;
inputData.sourcePoint=v_sourcePoint;
inputData.strength=v_strength;
inputData.layer=v_layer;

    float alpha = 1.0;
    vec3 color = vec3(1.0);
    if (inputData.layer == 0u) {
        float r = length(inputData.sourcePoint - vec2(-0.5, 0.2)) / 108.5;
        alpha = radialOpacity(r, 0.312, 0.624) * 0.60;
    } else if (inputData.layer == 1u) {
        float r = length(inputData.sourcePoint - vec2(-0.5, 0.9)) / 113.1;
        alpha = radialOpacity(r, 0.297, 0.503) * 0.60;
        color = vec3(0.82, 1.0, 0.902);
    } else if (inputData.layer == 2u) {
        alpha = 0.96;
    } else if (inputData.layer == 3u) {
        float r = saturate(length(inputData.sourcePoint) / length(vec2(176.0, -170.0)));
        alpha = 1.0 - r;
        color = mix(vec3(0.694, 0.969, 1.0), vec3(0.663, 0.957, 1.0), r);
    } else if (inputData.layer == 5u) {
        alpha = radialOpacity(length(inputData.sourcePoint) / length(vec2(228.9, 3.9)), 0.237, 0.623);
    }
    if (uint(u.appearance.x) == 1u) {
        color = inputData.layer == 0u ? vec3(0.635,0.749,1.0) : vec3(1.0);
        // The white source retains only the circular halo, without the extra
        // star-shaped glow used by the blue material.
        if (inputData.layer == 1u) { alpha = 0.0; }
    } else if (uint(u.appearance.x) == 2u) {
        color = inputData.layer == 1u ? vec3(0.82,0.96,1.0) : vec3(1.0);
    }
    alpha *= inputData.strength;
    fragColor = vec4(color * alpha, alpha);

}
`;var Fe=`#version 300 es
precision highp float;
precision highp int;
#define saturate(x) clamp(x,0.0,1.0)
struct Vertex { vec4 position; vec4 normal; vec4 surface; };
struct Uniforms {
    mat4 model;
    mat4 projection;
    mat4 inverseModel;
    vec4 parameters; // time, refraction, brightness, sparkles
    vec4 viewport;   // width, height, optical plane count, unused
    vec4 sparkleShape; // main layer scale, contour morph, core scale, star glow scale
    vec4 sparkleHalo;  // circular glow scale, main face rotation, horizontal correction, visibility
    vec4 crownGradient;
    vec4 pavilionGradient;
    vec4 lightSweep; // diagonal position, environment phase, transmission, reserved
    vec4 facetProjection; // reference pitch cosine/sine, source units, projected top
    vec4 crownSweep;
    vec4 rightCrownSweep;
    vec4 leftCrownSweep;
    vec4 pavilionSweep;
    vec4 rightPavilionSweep;
    vec4 leftPavilionSweep;
    vec4 appearance; // palette identifier, reserved
    vec4 referenceCrownFlash;
    vec4 referencePavilionFlash;
};
struct Raster {
    vec4 position ;
    vec3 localPosition;
    vec3 normal;
    vec3 worldPosition;
    vec3 facetWeights; // table, crown, pavilion; interpolated across rounded edges
};
struct SparkleVertex { vec4 contours; vec4 material; };
struct SparkleRaster {
    vec4 position ;
    vec2 sourcePoint;
    float strength ;
    uint layer ;
};
struct SparkleAnchor { vec4 position; vec4 normal; };
uniform Uniforms u;
uniform vec4 planes[17];
uniform SparkleAnchor anchors[8];
out vec2 v_sourcePoint;
flat out float v_strength;
flat out uint v_layer;
layout(location=0) in vec4 a_contours; layout(location=1) in vec4 a_material; uniform uint baseInstance;

void main(){

    SparkleVertex v = SparkleVertex(a_contours,a_material);
 uint instance=uint(gl_InstanceID)+baseInstance;
    uint layer = uint(v.material.x);
    const float authoringToWorld = 2.0 / 447.9;
    vec3 local = anchors[instance].position.xyz;
    vec3 normal = anchors[instance].normal.xyz;
    if (instance == 0u) {
        float c = cos(u.sparkleHalo.y), s = sin(u.sparkleHalo.y);
        local.xz = vec2(c*local.x + s*local.z, -s*local.x + c*local.z);
        normal.xz = vec2(c*normal.x + s*normal.z, -s*normal.x + c*normal.z);
    }
    if (instance != 0u) { local += normal * 0.008; }
    vec3 worldNormal = (u.model * vec4(normal, 0.0)).xyz;
    float pulse = pow(max(0.0, sin(u.parameters.x * 2.1 + float(instance) * 2.37 + 1.5)), 16.0);
    float front = instance == 0u ? u.sparkleHalo.w : smoothstep(0.15, 0.55, worldNormal.z);
    float strength = front * u.parameters.w;
    vec4 center = u.projection * u.model * vec4(local, 1.0);
    if (u.viewport.w > 0.0) {
        center = vec4(0.0, 0.0, 0.5, 1.0);
        strength = instance == 0u ? u.parameters.w : 0.0;
    }
    float morph = instance == 0u ? u.sparkleShape.y : 0.0;
    vec2 sourcePoint = mix(v.contours.xy, v.contours.zw, morph);
    float groupScale = 1.0;
    vec2 offset = vec2(0.0);
    if (layer == 0u) { groupScale = u.sparkleHalo.x; offset.y = 5.9; }
    if (layer == 1u) { groupScale = u.sparkleShape.w; offset.y = -0.8; }
    if (layer == 2u) { groupScale = u.sparkleShape.z; offset.y = -0.9; }
    if (layer == 3u) { groupScale = 0.309; offset = vec2(0.6, -0.4); }
    float mainEnvelope = u.viewport.w > 0.0 ? 1.0 : u.sparkleHalo.w;
    float scale = instance == 0u ? u.sparkleShape.x * mainEnvelope : (0.632 / 0.75) * pulse;
    vec2 point = (sourcePoint * groupScale + offset) * authoringToWorld * scale;
    SparkleRaster result;
    // Correct the anchor with the gem, but keep the authored flare proportions.
    result.position = center + center.w * vec4(point.x * u.projection[0][0] / u.sparkleHalo.z,
                                  -point.y * u.projection[1][1], 0.0, 0.0);
    result.sourcePoint = sourcePoint;
    result.strength = strength;
    result.layer = layer;
    gl_Position=result.position; gl_Position.z=gl_Position.z*2.0-gl_Position.w;
v_sourcePoint=result.sourcePoint;
v_strength=result.strength;
v_layer=result.layer;

}
`;var Dt=new URL("./assets/models/ton-diamond/v1/",document.baseURI).href,x=4,Ce=4,Oe=16,Rt=3,Ge=2,At=0,te=42,zt=240,qe=1440,It=36,Mt=40,Ye=["crownGradient","pavilionGradient","lightSweep","crownSweep","rightCrownSweep","leftCrownSweep","pavilionSweep","rightPavilionSweep","leftPavilionSweep"],Lt=["model","inverseModel","projection"],Nt=["parameters","viewport","sparkleShape","sparkleHalo","facetProjection","appearance",...Ye],Ke=17,Wt=.72,kt=1.52,Ft=.9975,Ct=6,Ot=.5,Gt=.12,Ut=3,be=90,Ht=360/Math.PI,Vt=.035,Ue=Math.sin(.25),Xt=Math.sin(.96),He=Math.PI/2,Ve=4,Ee=8,jt=7,Bt=Math.PI/15,qt=Math.PI*(2/15),Yt=.06,Kt=.34,Zt=.001,$t=.596,Jt=1/60,Qt=.1,Ze=10.54,ee;function $e(e,t){return t===void 0?Jt:Math.min(Qt,(e-t)/1e3)}async function Je(e){let t=Xe(e,We,Ne),a=Xe(e,Fe,ke),[o]=await Promise.all([eo(),ao(e,[t,a])]);return oo(e,o,{diamondProgram:Be(e,t),sparkleProgram:Be(e,a),diamond:Se(e,o.vertices,Rt),mainSparkle:Se(e,o.mainSparkle,Ge),smallSparkles:Se(e,o.smallSparkles,Ge)})}function eo(){return ee||(ee=to(),ee.catch(()=>{ee=void 0})),ee}async function to(){let[e,t,a,o,v,i,u,h,w]=await Promise.all([M("vertices"),M("main"),M("small"),M("frames"),M("planes"),M("anchors"),M("widths"),M("facetProjection"),M("camera")]);if(o.length!==(qe+1)*te||v.length!==Ke*x||i.length!==Ee*2*x||u.length!==be+1||h.length!==x||w.length!==Ut)throw new Error("Unexpected diamond model data");return{vertices:e,mainSparkle:t,smallSparkles:a,frames:o,planes:v,anchors:i,widths:u,facetProjection:h,camera:w}}function oo(e,t,a){let{frames:o,planes:v,anchors:i,widths:u,facetProjection:h,camera:w}=t,{diamondProgram:L,sparkleProgram:y,diamond:N,mainSparkle:q,smallSparkles:S}=a,A=w[0],P=new Float32Array(te),W=new Float32Array(Oe),U=new Float32Array(Oe),z=no(1,w,u[0]),V=z[0];e.depthFunc(e.LEQUAL),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA),e.enable(e.SCISSOR_TEST),[L,y].forEach(X);function k(p,d,l,f,c,m){F(l);let _=Math.cos(m),D=m+A;C(D,c);let E=io(c,D,u);z[0]=V*E;let O=0,b=-1;for(let J=0;J<Ve;J++){let H=J*2*Math.PI/Ve,ie=_*Math.cos(c+H);ie>b&&(b=ie,O=H)}let{lastYaw:R,lastTilt:j}=p,Y=R===void 0||j===void 0||f<=0?$t:Math.hypot(Math.atan2(Math.sin(c-R),Math.cos(c-R)),D-j)/f;p.lastYaw=c,p.lastTilt=D;let K=Q(1-Math.acos(Q(b,-1,1))/Bt,0,1),Z=Q((qt/Math.max(Y,Zt)-Yt)/Kt,0,1),$=Pe(Z)*Pe(K),{x:ae,y:ne,size:G}=d;e.viewport(ae,ne,G,G),e.scissor(ae,ne,G,G),e.clear(e.COLOR_BUFFER_BIT|e.DEPTH_BUFFER_BIT),I(L,G,l,O,E,$),e.disable(e.BLEND),e.enable(e.DEPTH_TEST),e.enable(e.CULL_FACE),e.bindVertexArray(N.vao),e.drawArrays(e.TRIANGLES,0,N.vertexCount),I(y,G,l,O,E,$),e.enable(e.BLEND),e.disable(e.CULL_FACE),e.disable(e.DEPTH_TEST),e.bindVertexArray(q.vao),e.uniform1ui(y.uniforms.baseInstance,0),e.drawArraysInstanced(e.TRIANGLES,0,q.vertexCount,1),e.bindVertexArray(S.vao),e.uniform1ui(y.uniforms.baseInstance,1),e.drawArraysInstanced(e.TRIANGLES,0,S.vertexCount,jt)}function F(p){let d=p*zt%qe,l=Math.floor(d),f=d-l,c=l*te;for(let m=0;m<te;m++)P[m]=se(o[c+m],o[c+te+m],f)}function C(p,d){let l=Math.sin(p),f=Math.cos(p),c=Math.sin(d),m=Math.cos(d);W.set([m,l*c,-f*c,0,0,f,l,0,c,-l*m,f*m,0,0,0,0,1]),U.set([m,0,c,0,l*c,f,-l*m,0,-f*c,l,f*m,0,0,0,0,1])}function X({program:p,uniforms:d}){e.useProgram(p),e.uniform4f(d.appearance,At,0,0,0),e.uniform4fv(d.planes,v),e.uniform4fv(d.facetProjection,h);for(let l=0;l<Ee;l++)e.uniform4fv(d[`anchors[${l}].position`],i,l*2*x,x),e.uniform4fv(d[`anchors[${l}].normal`],i,(l*2+1)*x,x)}function I({program:p,uniforms:d},l,f,c,m,_){e.useProgram(p),e.uniform4f(d.viewport,l,l,Ke,0),e.uniformMatrix4fv(d.model,!1,W),e.uniformMatrix4fv(d.inverseModel,!1,U),e.uniformMatrix4fv(d.projection,!1,z),e.uniform4f(d.parameters,f,Wt,1,1),e.uniform4fv(d.sparkleShape,P,It,x),e.uniform4f(d.sparkleHalo,P[Mt],c,m,_),Ye.forEach((D,E)=>{e.uniform4fv(d[D],P,E*x,x)})}return{draw:k}}async function M(e){let t=`${Dt}${e}.bin`,a=await fetch(t);if(!a.ok)throw new Error(`Cannot load ${t}`);return new Float32Array(await a.arrayBuffer())}function Xe(e,t,a){let o=e.createProgram();return e.attachShader(o,je(e,e.VERTEX_SHADER,t)),e.attachShader(o,je(e,e.FRAGMENT_SHADER,a)),e.linkProgram(o),o}function je(e,t,a){let o=e.createShader(t);return e.shaderSource(o,a),e.compileShader(o),o}async function ao(e,t){let a=e.getExtension("KHR_parallel_shader_compile");if(a)for(;!t.every(o=>e.getProgramParameter(o,a.COMPLETION_STATUS_KHR));)await new Promise(o=>requestAnimationFrame(o))}function Be(e,t){if(!e.getProgramParameter(t,e.LINK_STATUS))throw new Error(e.getProgramInfoLog(t)||"Cannot link diamond shaders");let a={planes:e.getUniformLocation(t,"planes[0]"),baseInstance:e.getUniformLocation(t,"baseInstance")};[...Lt,...Nt].forEach(o=>{a[o]=e.getUniformLocation(t,`u.${o}`)});for(let o=0;o<Ee;o++)["position","normal"].forEach(v=>{let i=`anchors[${o}].${v}`;a[i]=e.getUniformLocation(t,i)});return{program:t,uniforms:a}}function Se(e,t,a){let o=e.createVertexArray();e.bindVertexArray(o),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,t,e.STATIC_DRAW);let v=a*x*Ce;for(let i=0;i<a;i++)e.enableVertexAttribArray(i),e.vertexAttribPointer(i,x,e.FLOAT,!1,v,i*x*Ce);return{vao:o,vertexCount:t.length/(a*x)}}function no(e,t,a){let o=t[1],v=t[2],i=Math.max(1,1/e)*kt*(a/Ft),u=1/v,h=-u/o,w=Gt/i;return new Float32Array([1/(e*i),0,0,0,0,1/i,0,0,0,w*h,-u/Ct,h,0,w*u,Ot*u,u])}function io(e,t,a){let o=Math.abs(e-Math.round(e/He)*He),v=Math.min(be,o*Ht),i=Math.min(be-1,Math.floor(v)),u=ro(a,i,v-i),h=(1-Vt*Math.sin(2*o)**2)*a[0];return 1+(1-Pe(Q((Math.abs(Math.sin(t))-Ue)/(Xt-Ue),0,1)))*(h/u-1)}function ro(e,t,a){let o=e[t],v=e[t+1],i=t===0?0:(v-e[t-1])/2,u=t+2>=e.length?0:(e[t+2]-o)/2;return((((o-v)*2+i+u)*a+((v-o)*3-i*2-u))*a+i)*a+o}function Pe(e){return e*e*(3-2*e)}var co="rating-diamond-canvas",lo=.2,so=9.5,de=1.8,uo=3,po=250,mo=2,vo=.5,fo=10,ho=1/120,go=196,wo=.42,yo=14,Qe=1e-4,oe=360,xo=oe/Ze,So=22,me=.12,ve=.65,bo=me*ve/(ve-me)*Math.log(ve/me),Po=dt(bo),et=8,Eo=220,tt=oe/2/Eo,ue=63,ot=(6*Math.PI)**2,at=2*.8*3*2*Math.PI,To=1/120,nt=286,_o=.12,it=4.2,Do=600,Ro=.08,Ao=1117,rt=.7,zo=.1,pe=.75,B;function lt(e,t,a){if(Ie()){a.onError();return}if(B??(B=Io()),!B){a.onError();return}B.attach(e,t,a)}function st(){return!!B?.hasDrawn()}function Io(){let e=document.createElement("canvas"),t=e.getContext("webgl2",{failIfMajorPerformanceCaveat:!0});if(!t){xe("no GPU for WebGL 2");return}e.className=co;let a=window.devicePixelRatio||1,o=Le(),v={},i,u,h=1,w,L,y=0,N=!1,q=0,S=0,A=0,P=0,W=0,U=0,z=0,V=0,k=0,F=0,C=pe,X=0,I=[],p,d,l,f,c=!1,m=0,_,D=!1,E=!1,O=1,b=1,R=0,j=0,Y=0,K=0,Z=0;function $(n){if(!e.isConnected){w=void 0;return}if(w=requestAnimationFrame($),o.track(n),L!==void 0&&n-L<so)return;let r=$e(n,L);L=n,y+=r,l!==void 0&&y>=l&&(l=void 0),O=se(O,E?mo:1,1-Math.exp(-r*fo)),p?ne():J(r),G(r);let g=c||b!==1,s=Math.round(q*a*(g?h:1));e.width!==s&&(e.width=s,e.height=s),i.draw(v,{x:0,y:0,size:e.width},y,r,ct(S),ct(A)),N||(N=!0,l=y+lo,f=l,u?.onFirstFrame())}function ae(){return f===void 0||y<f?1:1+(So-1)*dt(y-f)/Po}function ne(){if(!p)return;let n=p,r=Math.max(0,y-n.startTime)/n.duration;n.onUpdate(Math.min(r,1)),r>=1&&(p=void 0,n.onEnd?.())}function G(n){let r=c?h:E?1+(h-1)*vo:1;if(b===r&&R===0)return;let g=n;for(;g>0;){let s=Math.min(g,ho);R+=((r-b)*go-2*wo*yo*R)*s,b+=R*s,g-=s}Math.abs(b-r)<Qe&&Math.abs(R)<Qe&&(b=r,R=0),e.style.transform=b===1?"":`scale(${Math.min(h,b)})`}function J(n){let r=N&&l===void 0?xo*O*ae():0,g=n;for(;g>0;){let T=Math.min(g,To);if(g-=T,!c){C+=T;let Re=Math.exp(-it*T);P+=k*(1-Re)/it,k*=Re;let ge=Math.exp(-T/rt),Ae=F*rt*(1-ge);F=Math.abs(F*ge)<zo?0:F*ge;let ze=r*T*Math.min(C/pe,1);P+=Ae+ze,S+=Ae+ze,W=0}z+=((P-S)*ot-at*z)*T,V+=((W-A)*ot-at*V)*T,S+=z*T,A+=V*T}let s=Math.trunc(S/oe)*oe;S-=s,P-=s}function H(){P=S,W=A,z=0,V=0,k=0,F=0}function ie(){let n=S,r=oe*uo,g=(d??3*r/de)*de;d=void 0,A=0,p={startTime:y,duration:de,getVelocity:s=>(6*r*s*(1-s)+g*(3*s*s-4*s+1))/de,onUpdate:s=>{S=n+r*s*s*(3-2*s)+g*s*(1-s)**2,A=0},onEnd:()=>{H(),C=pe}}}function ft(n){if(n.button!==0||n.isPrimary===!1||c)return;c=!0,m=performance.now(),_=n.pointerId,D=!1,d=p?.getVelocity?.(Math.min(1,Math.max(0,y-p.startTime)/p.duration)),p=void 0,H();let r=Math.min(ue-.01,Math.max(-ue+.01,A));U=r/(1-Math.abs(r)/ue),X=m,I=[{x:n.clientX,at:m}],j=K=n.clientX,Y=Z=n.clientY,e.setPointerCapture(n.pointerId)}function ht(n){E=n.pointerType==="mouse"}function gt(){E=!1}function wt(n){if(!c||n.pointerId!==_)return;if(!n.buttons){he(n);return}!D&&Math.hypot(n.clientX-j,n.clientY-Y)>et&&(D=!0);let r=performance.now(),g=(n.clientX-K)*tt;P+=g,U+=(n.clientY-Z)*tt,W=U/(1+Math.abs(U)/ue);let s=Math.min(.1,Math.max(1/240,(r-X)/1e3));for(k=Math.min(nt,Math.max(-nt,g/s)),X=r,I.push({x:n.clientX,at:r});I.length>2&&I[0].at<r-Ro*1e3;)I.shift();K=n.clientX,Z=n.clientY}function he(n){if(!c||n.pointerId!==_)return;c=!1,_=void 0,C=0;let r=performance.now();if(!D&&n.type==="pointerup"&&Math.hypot(n.clientX-j,n.clientY-Y)<=et&&r-m<=po){ie();return}if(d=void 0,n.type!=="pointerup"||r-X>_o*1e3){k=0;return}let s=I[0],T=s?(n.clientX-s.x)/Math.max((r-s.at)/1e3,1/240):0;Math.abs(T)>Do&&(P=S,z=0,k=0,F=Math.sign(T)*Ao)}function re(n){n?.type==="lostpointercapture"&&(!c||n.pointerId!==_)||(E=!1,O=1,c&&(c=!1,_=void 0,d=void 0,C=0,H()))}function ce(){i&&e.isConnected&&!document.hidden?yt():(re(),De())}function yt(){w===void 0&&(L=void 0,o.reset(),w=requestAnimationFrame($))}function De(){w!==void 0&&(cancelAnimationFrame(w),w=void 0)}function le(){B=void 0,De(),xt(),document.removeEventListener("visibilitychange",ce),window.removeEventListener("blur",re),e.removeEventListener("webglcontextlost",le),e.remove(),t.getExtension("WEBGL_lose_context")?.loseContext(),u?.onError()}let xt=Me(le);return document.addEventListener("visibilitychange",ce),window.addEventListener("blur",re),e.addEventListener("webglcontextlost",le),e.addEventListener("pointerdown",ft),e.addEventListener("pointermove",wt),e.addEventListener("pointerup",he),e.addEventListener("pointercancel",he),e.addEventListener("lostpointercapture",re),e.addEventListener("pointerenter",ht),e.addEventListener("pointerleave",gt),e.addEventListener("touchstart",Mo,{passive:!1}),Je(t).then(n=>{i=n,ce()}).catch(le),{hasDrawn:()=>N,attach(n,{size:r,pressScale:g},s){e.parentElement&&e.parentElement!==n&&u?.onDetach?.(),u=s,h=g,c=!1,_=void 0,E=!1,b=1,R=0,e.style.transform="",p||(H(),W=0,C=pe),f=N?y:void 0,q=r,e.style.width=`${r}px`,e.style.height=`${r}px`,n.appendChild(e),ce()}}}function dt(e){return Math.exp(-e/ve)-Math.exp(-e/me)}function Mo(e){e.preventDefault()}function ct(e){return e*Math.PI/180}var fe=null,ut=0;function mt(){return document.querySelector("#screen-compare.active .rating-diamond-stage")}function pt(e){let t=e.querySelector(".rating-diamond");t&&(t.style.transition="opacity 200ms linear",t.style.opacity="0",window.setTimeout(()=>t.remove(),220))}function _e(e=!1){let t=mt();if(!t)return;if(t.querySelector("canvas.rating-diamond-canvas")&&!e){fe=t;return}let o=Math.min(Math.round(window.innerWidth*.66),230);fe===t&&ut===o&&!e||(fe=t,ut=o,lt(t,{size:o,pressScale:1.7},{onFirstFrame:()=>pt(t),onError:()=>console.warn("[VPN Finder] Original TON Connect WebGL diamond could not be initialized."),onDetach:()=>{}}),st()&&pt(t))}function vt(){document.querySelector("#screen-compare .rating-diamond-stage canvas.rating-diamond-canvas")?.remove(),fe=null}window.mountFinderTonDiamond=()=>_e();window.parkFinderTonDiamond=vt;var Te=document.getElementById("screen-compare");Te&&new MutationObserver(()=>{Te.classList.contains("active")?_e():vt()}).observe(Te,{attributes:!0,attributeFilter:["class"]});window.addEventListener("resize",()=>{mt()&&_e(!0)},{passive:!0});})();
