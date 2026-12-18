import { RulesetPlugin } from '../../core/types';
import { chainSprintRuleset } from './chainSprint';

export const MODE_REGISTRY: Record<string, RulesetPlugin> = {
  chain_sprint: chainSprintRuleset,
};
