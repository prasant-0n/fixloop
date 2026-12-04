import type { Request, Response } from 'express';
import type { HealthService } from './health.service.js';
import { sendSuccess } from '../../shared/http/response.js';
import { DependencyUnavailableError } from '@fixloop/shared-kernel';

export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  live = (_req: Request, res: Response): void => {
    sendSuccess(res, 200, 'Service alive', this.healthService.getLiveness());
  };

  ready = async (_req: Request, res: Response): Promise<void> => {
    const result = await this.healthService.checkReadiness();
    if (result.status !== 'ready') {
      throw new DependencyUnavailableError('One or more core dependencies are unavailable');
    }
    sendSuccess(res, 200, 'Service ready', result);
  };
}
