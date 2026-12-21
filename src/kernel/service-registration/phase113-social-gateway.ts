import type { Phase } from './helpers';
import type { IEventBus } from '../types/interfaces';
import type { ISocialChannelRegistry } from '../contracts/social-gateway';
import { SocialChannelRegistry } from '../services/social-gateway/social-channel-registry';
import { SocialGatewayService } from '../services/social-gateway/social-gateway-service';

export const registerPhase113: Phase = ({ register }) => {
    register('socialChannelRegistry', () => new SocialChannelRegistry());
    register(
        'socialGatewayService',
        (container) =>
            new SocialGatewayService(
                container.get<ISocialChannelRegistry>('socialChannelRegistry'),
                container.get<IEventBus>('eventBus'),
            ),
    );
};
