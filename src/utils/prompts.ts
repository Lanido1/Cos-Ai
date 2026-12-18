import type {
  BackgroundMode,
  NodeId,
  ResolutionMode,
  ResolutionToken,
  StudioControls,
} from '../types/studio';

/**
 * Strict per-node background lookup table for the official Gemini API.
 * TRANSPARENT is allowed ONLY on Node 1B, Node 2, Node 3A, and Node 5-FX.
 */
export const NODE_BACKGROUND_MODE: Record<NodeId, BackgroundMode> = {
  '1A': 'AUTO',
  '1B': 'TRANSPARENT',
  '2': 'TRANSPARENT',
  '3A': 'TRANSPARENT',
  '3B': 'AUTO',
  '4': 'AUTO',
  '4B': 'AUTO',
  '5-8K': 'AUTO',
  '5-FX': 'TRANSPARENT',
};

export function getNodeResolution(
  nodeId: NodeId,
  resolutionMode: ResolutionMode
): ResolutionToken {
  if (nodeId === '5-8K') {
    return '8K';
  }
  if (nodeId === '5-FX') {
    return '4K';
  }
  if (nodeId === '4B') {
    return '2K';
  }
  if (resolutionMode === 'preview_1k') {
    return '1K';
  }

  switch (nodeId) {
    case '1A':
    case '1B':
    case '2':
    case '3B':
      return '2K';
    case '3A':
    case '4':
      return '4K';
    default:
      return '2K';
  }
}

function getLiquifyClause(controls: StudioControls): string {
  const pearNote = controls.preservePearThighs
    ? 'Preserve natural pear-shaped hip and soft thigh fullness without over-thinning legs into sticks.'
    : 'Slim and lengthen legs evenly while keeping anatomical realism.';

  const faceLockNote = controls.lockOriginalFaceShape
    ? 'CRITICAL FACE-LOCK RULE: Strictly lock the facial outline, jawline contour, cheek contour, and facial feature placement pixel-aligned to the original photo—do NOT reshape the face or jaw; apply liquify adjustments ONLY to body, waist, shoulders, arms, and legs so the user can mask-erase back to the original face in Photoshop with zero misalignment.'
    : 'Refine jawline and cheek contour gently into a clean, natural East Asian aesthetic while preserving likeness.';

  switch (controls.liquifyIntensity) {
    case 'gentle':
      return [
        'Apply gentle, natural posture and silhouette polish: tidy waist contour, slightly smooth upper-arm lines, relax tense shoulders, and straighten leg posture subtly.',
        pearNote,
        faceLockNote,
      ].join(' ');
    case 'strong_anime':
      return [
        'Apply stronger anime-inspired commercial cosplay sculpting: sleek narrow waist-to-hip hourglass curve, refined collarbone and trapezius line, slimmed upper arms and calves, elongated leg proportions.',
        pearNote,
        faceLockNote,
      ].join(' ');
    case 'standard_pear':
    default:
      return [
        'Apply standard commercial cosplay 7.5-head East Asian proportion refinement: slim waist, smooth trapezius and armpit transitions, straightened limbs, balanced shoulder-to-hip hourglass/pear curve.',
        pearNote,
        faceLockNote,
      ].join(' ');
  }
}

function getSkinPresetClause(controls: StudioControls): string {
  switch (controls.skinPreset) {
    case 'xhs_porcelain_promist':
      return 'Target finish: luminous cool-porcelain matte skin aesthetic with creamy high-key midtones, clean shadow lift, and restrained 1/2 Black Pro-Mist optical highlight bloom.';
    case 'film_micrograin':
      return 'Target finish: editorial realistic film aesthetic with tactile micro-grain, organic skin pore fidelity, nuanced highlight roll-off, and subtle tonal depth.';
    case 'reference_adaptive':
    default:
      return 'Target finish: adapt skin tone clarity, specular roll-off, and optical bloom directly from the provided Reference Image while preserving natural human skin texture.';
  }
}

/**
 * Pure prompt template builder per pipeline node.
 * Appends ONLY the scoped supplemental instruction for `nodeId` (if non-empty)
 * and never uses forbidden background vocabulary.
 */
export function buildNodePrompt(
  nodeId: NodeId,
  controls: StudioControls,
  supplementalInstruction = ''
): string {
  let basePrompt = '';

  switch (nodeId) {
    case '1A': {
      const floorRule = controls.removeFloorProps
        ? 'Also completely remove studio floor props such as posing rugs, white carpets, wooden/acrylic posing boxes, and light stand bases, and inpaint clean continuous flooring matching the venue perspective.'
        : 'Preserve intentional floor styling props unless they are stray cables or distracting clutter.';

      basePrompt = [
        'Create a clean empty background plate from Image 1 (the Source Photo).',
        'Completely remove the cosplayer, wig, headwear, handheld props, ribbons, and trailing cape or dress fabric.',
        'Clean distracting environmental clutter including passersby, emergency exit signs, wall power sockets, stray light stands, and exposed cables.',
        floorRule,
        'Naturally inpaint all occluded architecture, walls, and flooring at exact original camera perspective, focal length, and lighting.',
      ].join(' ');
      break;
    }

    case '1B': {
      basePrompt = [
        'Isolate ONLY the cosplayer subject from Image 1 onto a true alpha-transparent layer.',
        'Include every element of the subject: hair, hairpins, headwear, ears, face, body, handheld props, costume layers, stockings, shoes, and trailing cape/fabric.',
        'Preserve exact canvas coordinates, scale, pose, facial expression, and lighting from Image 1.',
        'Deliver razor-clean alpha anti-aliased edges around fine hair strands, semi-sheer lace, stockings, and fluffy fur trim with zero background spill.',
      ].join(' ');
      break;
    }

    case '2': {
      basePrompt = [
        'Perform Stage-1 structural sculpting and clean base retouching on the transparent cosplayer subject in Image 1.',
        getLiquifyClause(controls),
        'Clean raw camera flaws: remove skin blemishes, acne, harsh nasolabial fold lines, neck creases, cakey foundation patches, dark joint shadows on knees/elbows, frizzy wig flyaways, hairspray speckles, awkward fabric bunching, loose threads, and visible clear bra/costume straps.',
        'Strictly lock original costume colors, wig color, stocking color and opacity, pose, and exact canvas alignment on a transparent background.',
      ].join(' ');
      break;
    }

    case '3A': {
      basePrompt = [
        'Perform Stage-2 commercial cosplay retouching and texture migration on the transparent subject (Image 1) guided by the Reference Image (Image 2).',
        getSkinPresetClause(controls),
        'High/Low frequency skin refinement: achieve an even, luminous porcelain-matte tone that eliminates muddy yellow-gray shadows and oily glare while retaining velvety micro-texture.',
        'Neutral-gray & Dodge/Burn 3D sculpting: sculpt the nose bridge, cheekbones, collarbones, and continuous luminous 3D cylindrical specular highlight ribbons along thighs, calves, and stockings.',
        'Wig & PBR material polish: render combed liquid-silk hair sheen without plastic glare; crisp micro-contrast on lace, satin, fur, and metallic trim.',
        'Cosplay makeup enhancement: clean defined aegyo-sal, sharp eyeliner, radial manga eyelashes, glassy eye catchlights, and restrained M-lip gloss.',
        'ANTI-COLOR-BLEED LOCK: Transfer ONLY lighting finish, skin clarity, and micro-contrast from Image 2. NEVER transfer Image 2 hair color, stocking color (never turn light stockings dark), outfit design, or props onto Image 1.',
        'Keep the output strictly aligned in position and scale on a transparent alpha canvas.',
      ].join(' ');
      break;
    }

    case '3B': {
      const bgStrategy =
        controls.backgroundStrategy === 'preserve_original_bokeh'
          ? 'Preserve the original color palette of Image 1 (the clean background plate) and apply smooth cinema wide-aperture optical bokeh, soft tonal depth, and subtle overhead light halation.'
          : 'Re-grade Image 1 (the clean background plate) using the cool atmospheric desaturation, color harmony, and soft wide-aperture optical bokeh inspired by Image 2 (the Reference Image), adding dreamy overhead light halation.';

      basePrompt = [
        'Perform background atmosphere and lens grading on the clean venue plate.',
        bgStrategy,
        'Strictly preserve exact architectural geometry, vanishing lines, floor plane, and camera perspective so the foreground subject will sit naturally in the scene.',
      ].join(' ');
      break;
    }

    case '4': {
      basePrompt = [
        'Composite the refined transparent subject (Image 1) onto the graded background plate (Image 2), matching the lighting mood and optical finish of the Reference Image (Image 3).',
        'Keep Image 1 at its exact canvas position and scale over Image 2.',
        'Add physically accurate cool-white ambient rim light wrapping along hair contours, shoulders, and costume edges.',
        'Generate soft ambient occlusion contact shadows where shoes and trailing fabric meet the floor.',
        'FACE LIGHT GUARD: Protect clean luminous facial skin from muddy gray or colored ambient spill.',
        getSkinPresetClause(controls),
        'Apply restrained 1/2 Black Pro-Mist / subtle Orton highlight bloom consistent across subject and background.',
      ].join(' ');
      break;
    }

    case '4B': {
      basePrompt = [
        'Perform high-definition 1:1 facial micro-retouching.',
        'Inputs: Image 1 is the full-resolution Original Photo face crop (identity & pore ground truth); Image 2 is the current Node 4 composited face crop (target lighting & skin tone); Image 3 is the Reference Image (makeup & texture finish).',
        'Refine ONLY eye clarity, glassy catchlights, radial manga eyelashes, defined aegyo-sal, natural M-lip gloss, subtle nose bridge sculpting, and velvety skin micro-texture.',
        'Strictly lock exact facial bone structure, eye shape, and likeness to Image 1 while matching the exact ambient skin brightness, color temperature, and neck/chin edge tone of Image 2 so the patch blends seamlessly.',
      ].join(' ');
      break;
    }

    case '5-8K': {
      basePrompt = [
        'Ultra-high-resolution 8K master upscale of Image 1.',
        'Enhance micro-detail fidelity across iris reflections, individual eyelashes, silk hair strands, lace embroidery, fabric weave, and velvety skin pores without introducing artificial sharpening halos, plastic smoothing, or color shifts.',
        'Maintain 100% composition, color grading, and facial likeness fidelity.',
      ].join(' ');
      break;
    }

    case '5-FX': {
      basePrompt = [
        'Generate a transparent foreground atmospheric lighting overlay matching the composition and light direction of Image 1.',
        'Output ONLY delicate out-of-focus foreground bokeh dust motes, soft overhead light wisps, and airy luminous mist streaks on a transparent alpha layer.',
        'Leave the central facial region clean and unobstructed so the overlay composites cleanly in Screen blend mode.',
      ].join(' ');
      break;
    }
  }

  const trimmedExtra = supplementalInstruction.trim();
  if (!trimmedExtra) {
    return basePrompt;
  }

  return `${basePrompt}\n\n[本步微调补充指令 / Step-Scoped Override]: ${trimmedExtra}`;
}
