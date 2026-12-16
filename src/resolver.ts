import Resolver from '@forge/resolver';
import { defineConflict } from './conflict';
import { defineExtract } from './extract';
import { defineRegister } from './register';

const resolver = new Resolver();
defineExtract(resolver);
defineRegister(resolver);
defineConflict(resolver);

export const handler = resolver.getDefinitions();
