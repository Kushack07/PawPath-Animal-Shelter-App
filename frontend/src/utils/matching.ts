import type { AdopterPreferences, PetListing } from '../types';
import { evaluateListingReliability, DEFAULT_FRESHNESS_CONFIG } from './freshness';

export interface MatchRecommendation {
  pet: PetListing;
  score: number;
  reasons: string[];
  considerations: string[];
}

export function buildMatchRecommendations(
  pets: PetListing[],
  prefs: AdopterPreferences,
  now: Date = new Date()
): MatchRecommendation[] {
  const activePets = pets.filter((pet) => {
    if (pet.publicationState !== 'published') return false;
    if (pet.availabilityStatus === 'adopted') return false;
    const rel = evaluateListingReliability(pet, DEFAULT_FRESHNESS_CONFIG, now);
    return rel.state !== 'expired_archived';
  });

  const results: MatchRecommendation[] = activePets.map((pet) => {
    let score = 0;
    const reasons: string[] = [];
    const considerations: string[] = [];

    if (prefs.preferredSpecies && prefs.preferredSpecies.length > 0) {
      if (prefs.preferredSpecies.includes(pet.species)) {
        score += 25;
        reasons.push(`Matches your preferred species (${pet.species.replace('_', ' ')})`);
      } else {
        score -= 10;
      }
    }

    if (prefs.preferredSizes && prefs.preferredSizes.length > 0) {
      if (prefs.preferredSizes.includes(pet.size)) {
        score += 20;
        reasons.push(`Matches your preferred size (${pet.size.replace('_', ' ')})`);
      }
    }

    if (prefs.preferredAges && prefs.preferredAges.length > 0) {
      if (prefs.preferredAges.includes(pet.ageGroup)) {
        score += 15;
        reasons.push(`Matches your preferred life stage (${pet.ageGroup})`);
      }
    }

    if (prefs.activityLevel && pet.energyLevel) {
      if (prefs.activityLevel === pet.energyLevel) {
        score += 20;
        reasons.push(`Aligns with your ${prefs.activityLevel} activity level`);
      } else if (
        (prefs.activityLevel === 'moderate' && pet.energyLevel === 'calm') ||
        (prefs.activityLevel === 'active' && pet.energyLevel === 'moderate')
      ) {
        score += 10;
        reasons.push(`Comfortable energy level (${pet.energyLevel}) for a ${prefs.activityLevel} routine`);
      } else if (prefs.activityLevel === 'calm' && pet.energyLevel === 'active') {
        score -= 10;
        considerations.push('Higher daily energy needs than your stated calm routine');
      }
    }

    if (prefs.hasChildren) {
      if (pet.goodWithChildren === 'yes') {
        score += 15;
        reasons.push('Shelter notes compatibility with children');
      } else if (pet.goodWithChildren === 'no') {
        score -= 25;
        considerations.push('Shelter advises a household without young children');
      } else {
        considerations.push('Compatibility with children is marked unknown — ask the shelter');
      }
    }

    if (prefs.hasDogs) {
      if (pet.goodWithDogs === 'yes') {
        score += 12;
        reasons.push('Shelter notes positive history with dogs');
      } else if (pet.goodWithDogs === 'no') {
        score -= 25;
        considerations.push('May prefer being the only dog in the home');
      }
    }

    if (prefs.hasCats) {
      if (pet.goodWithCats === 'yes') {
        score += 12;
        reasons.push('Shelter notes positive history with cats');
      } else if (pet.goodWithCats === 'no') {
        score -= 25;
        considerations.push('Shelter notes a home without cats may be safer');
      }
    }

    if (pet.experiencedAdopterPreferred) {
      if (prefs.experienceLevel === 'experienced') {
        score += 10;
        reasons.push('Fits households open to experienced-adopter guidance');
      } else if (prefs.experienceLevel === 'first_time') {
        score -= 10;
        considerations.push('Shelter suggests prior experience for this pet');
      }
    }

    if (pet.specialCareNeeded) {
      if (prefs.openToSpecialCare) {
        score += 10;
        reasons.push('Aligns with your openness to pets with special care needs');
      } else {
        considerations.push('Requires ongoing special care — review care notes carefully');
      }
    }

    if (prefs.postalCode && prefs.postalCode.trim().length >= 3) {
      const prefix = prefs.postalCode.trim().slice(0, 3);
      if (pet.postalCode.startsWith(prefix)) {
        score += 12;
        reasons.push(`Located in the ${prefix}xx postal area`);
      }
    }

    if (prefs.housingType === 'apartment' && pet.size === 'extra_large') {
      considerations.push('Extra-large size may require confirming space and building pet policies');
    }

    const rel = evaluateListingReliability(pet, DEFAULT_FRESHNESS_CONFIG, now);
    if (rel.state === 'needs_confirmation') {
      score -= 8;
      considerations.push('Listing needs reconfirmation — confirm availability before visiting');
    }

    return {
      pet,
      score,
      reasons: reasons.length > 0 ? reasons : ['Open option based on your general criteria'],
      considerations,
    };
  });

  return results
    .sort((a, b) => b.score - a.score || a.pet.name.localeCompare(b.pet.name))
    .slice(0, 8);
}
