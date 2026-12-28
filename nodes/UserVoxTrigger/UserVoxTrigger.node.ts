import type {
	IDataObject,
	IHookFunctions,
	ILoadOptionsFunctions,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { CREDENTIAL_TYPE, userVoxRequest } from '../shared/transport';

type SubscriptionListResponse = {
	subscriptions?: Array<{ id: string; url: string; active: boolean }>;
};

type SubscribeResponse = {
	id?: string;
	secret?: string;
};

type ProcessListResponse = {
	processes?: Array<{ _id: string; title?: string | null }>;
};

export class UserVoxTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'UserVox Trigger',
		name: 'userVoxTrigger',
		icon: { light: 'file:uservox.svg', dark: 'file:uservox.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '=Call completed',
		description: 'Starts a workflow when a UserVox AI call completes',
		defaults: {
			name: 'UserVox Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: CREDENTIAL_TYPE,
				required: true,
			},
		],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: '={{ $parameter["webhookPath"] }}',
			},
		],
		properties: [
			{
				displayName: 'Webhook Path',
				name: 'webhookPath',
				type: 'string',
				required: true,
				default: 'uservox-call-completed',
				description:
					'Path appended to this n8n instance webhook URL. Change it if another workflow already uses this path.',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Process Name or ID',
						name: 'processId',
						type: 'options',
						typeOptions: { loadOptionsMethod: 'getProcesses' },
						default: '',
						description:
							'Only trigger for calls of this process. Leave empty to trigger for every process in the project. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
					},
				],
			},
		],
	};

	methods = {
		loadOptions: {
			async getProcesses(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const response = await userVoxRequest<ProcessListResponse>(this, {
					method: 'GET',
					url: '/processes',
				});
				return (response.processes ?? []).map((process) => ({
					name: process.title || process._id,
					value: process._id,
				}));
			},
		},
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const staticData = this.getWorkflowStaticData('node');
				const subscriptionId = staticData.subscriptionId as string | undefined;
				if (!subscriptionId) return false;
				try {
					const response = await userVoxRequest<SubscriptionListResponse>(this, {
						method: 'GET',
						url: '/webhooks/subscriptions',
					});
					return (response.subscriptions ?? []).some(
						(sub) => sub.id === subscriptionId && sub.active !== false,
					);
				} catch (error) {
					this.logger.warn(
						`UserVox subscription check failed: ${error instanceof Error ? error.message : String(error)}`,
					);
					return false;
				}
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const webhookUrl = this.getNodeWebhookUrl('default');
				if (!webhookUrl) {
					throw new NodeOperationError(this.getNode(), 'Could not resolve the n8n webhook URL');
				}
				const options = this.getNodeParameter('options', {}) as IDataObject;
				const processId = (options.processId as string | undefined) || '';
				const body: IDataObject = { url: webhookUrl, event: 'call.completed' };
				if (processId) body.processId = processId;

				const response = await userVoxRequest<SubscribeResponse>(this, {
					method: 'POST',
					url: '/webhooks/subscribe',
					body,
				});
				if (!response.id) {
					throw new NodeOperationError(
						this.getNode(),
						'UserVox did not return a subscription id',
					);
				}
				const staticData = this.getWorkflowStaticData('node');
				staticData.subscriptionId = response.id;
				staticData.webhookUrl = webhookUrl;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const staticData = this.getWorkflowStaticData('node');
				const subscriptionId = staticData.subscriptionId as string | undefined;
				if (subscriptionId) {
					try {
						await userVoxRequest(this, {
							method: 'DELETE',
							url: `/webhooks/unsubscribe/${encodeURIComponent(subscriptionId)}`,
						});
					} catch (error) {
						this.logger.warn(
							`UserVox unsubscribe failed for ${subscriptionId}: ${error instanceof Error ? error.message : String(error)}`,
						);
					}
					delete staticData.subscriptionId;
					delete staticData.webhookUrl;
				}
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const body = this.getBodyData();
		return {
			workflowData: [[{ json: body }]],
		};
	}
}
