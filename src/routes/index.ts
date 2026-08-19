import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { healthRoutes } from './health';

export const apiRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  await fastify.register(healthRoutes);
};
