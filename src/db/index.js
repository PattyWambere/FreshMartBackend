import { config } from '../config.js';
import { MemoryStore } from './memoryStore.js';
import { PostgresStore } from './postgresStore.js';

export function createStore(customConfig = config) {
  if (customConfig.dbMode === 'postgres') {
    return new PostgresStore(customConfig);
  }
  return new MemoryStore();
}
