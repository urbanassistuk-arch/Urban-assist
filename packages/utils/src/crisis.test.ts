import { describe, expect, it } from 'vitest';
import { CRISIS_PHRASES, detectCrisis } from './crisis';

describe('detectCrisis', () => {
  it('flags "I want to end my life"', () => {
    expect(CRISIS_PHRASES).toContain('end my life');
    expect(detectCrisis('I want to end my life')).toBe(true);
  });

  it('flags an overdose mention — safer to over-show', () => {
    expect(detectCrisis('overdose of cleaning fluid')).toBe(true);
  });

  it("flags \"I don't want to be here anymore\"", () => {
    expect(detectCrisis("I don't want to be here anymore")).toBe(true);
  });

  it('does not flag "kill the mould"', () => {
    expect(detectCrisis('kill the mould in my bathroom')).toBe(false);
  });

  it('does not flag an ordinary booking question', () => {
    expect(detectCrisis('What time is my booking tomorrow?')).toBe(false);
  });

  it('does not flag ordinary praise', () => {
    expect(detectCrisis('The service was superb, thank you')).toBe(false);
  });
});
