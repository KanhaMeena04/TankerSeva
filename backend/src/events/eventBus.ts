import { EventEmitter } from 'node:events';

export const domainEventBus = new EventEmitter();
domainEventBus.setMaxListeners(50);
