import Resolver from '@forge/resolver';
import { defineConflict } from './conflict';
import { defineExtract } from './extract';
import { defineInbox } from './inbox';
import { defineMacro } from './macro';
import { defineRegister } from './register';
import { defineSettings } from './settings';

const resolver = new Resolver();
defineExtract(resolver);
defineRegister(resolver);
defineConflict(resolver);
defineInbox(resolver);
defineMacro(resolver);
defineSettings(resolver);

export const handler = resolver.getDefinitions();
