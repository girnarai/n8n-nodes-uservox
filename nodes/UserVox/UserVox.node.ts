import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { getProjectId, parseJsonObject, userVoxRequest } from '../shared/transport';

const showOnlyForLead = { resource: ['lead'] };
const showOnlyCreate = { resource: ['lead'], operation: ['create'] };
const showOnlyUpdate = { resource: ['lead'], operation: ['update'] };
const showOnlyGet = { resource: ['lead'], operation: ['get'] };
const showWhenUpdateById = { resource: ['lead'], operation: ['update'], lookupBy: ['leadId'] };
const showWhenUpdateByRef = { resource: ['lead'], operation: ['update'], lookupBy: ['referenceId'] };
const showWhenGetById = { resource: ['lead'], operation: ['get'], lookupBy: ['leadId'] };
const showWhenGetByRef = { resource: ['lead'], operation: ['get'], lookupBy: ['referenceId'] };

type ProcessListResponse = {
	processes?: Array<{ _id: string; title?: string | null }>;
};

export class UserVox implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'UserVox',
		name: 'userVox',
		icon: { light: 'file:uservox.svg', dark: 'file:uservox.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Create and update leads for AI voice calls, and look up leads in UserVox',
		defaults: {
			name: 'UserVox',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'userVoxApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [{ name: 'Lead', value: 'lead' }],
				default: 'lead',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: showOnlyForLead },
				options: [
					{
						name: 'Create',
						value: 'create',
						action: 'Create a lead and start an AI call',
						description: 'Create a lead (POST /leads/initiate) and queue or start its AI calling workflow',
					},
					{
						name: 'Get',
						value: 'get',
						action: 'Get a lead',
						description: 'Get a lead with its activities (GET /leads/get)',
					},
					{
						name: 'Update',
						value: 'update',
						action: 'Update a lead',
						description: 'Update lead details or move it to another state (POST /leads/update, asynchronous)',
					},
				],
				default: 'create',
			},
			// ---- Create ----
			{
				displayName: 'Process Name or ID',
				name: 'processId',
				type: 'options',
				required: true,
				typeOptions: { loadOptionsMethod: 'getProcesses' },
				default: '',
				displayOptions: { show: showOnlyCreate },
				description: 'Process whose AI calling workflow runs for this lead. ,. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Name',
				name: 'name',
				type: 'string',
				required: true,
				default: '',
				displayOptions: { show: showOnlyCreate },
				description: 'Full name of the lead',
			},
			{
				displayName: 'Phone',
				name: 'phone',
				type: 'string',
				required: true,
				default: '',
				displayOptions: { show: showOnlyCreate },
				description: 'Phone number in international format, for example +919876543210',
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: showOnlyCreate },
				options: [
					{
						displayName: 'Call Now',
						name: 'callNow',
						type: 'boolean',
						default: false,
						description: 'Whether to start the call immediately instead of queueing initialization',
					},
					{
						displayName: 'Email',
						name: 'email',
						type: 'string',
						default: '',
						placeholder: 'name@email.com',
						description: 'Email address of the lead',
					},
					{
						displayName: 'Initialize',
						name: 'init',
						type: 'boolean',
						default: true,
						description: 'Whether to initialize the lead so its AI calling workflow runs',
					},
					{
						displayName: 'Metadata',
						name: 'metadata',
						type: 'json',
						default: '{}',
						description: 'Extra lead fields as a JSON object',
					},
					{
						displayName: 'Reference ID',
						name: 'referenceId',
						type: 'string',
						default: '',
						description: 'Your own identifier for the lead, used to match it later',
					},
				],
			},
			// ---- Update ----
			{
				displayName: 'Identify Lead By',
				name: 'lookupBy',
				type: 'options',
				required: true,
				noDataExpression: true,
				displayOptions: { show: showOnlyUpdate },
				options: [
					{ name: 'Lead ID', value: 'leadId' },
					{ name: 'Reference ID', value: 'referenceId' },
				],
				default: 'leadId',
			},
			{
				displayName: 'Lead ID',
				name: 'leadId',
				type: 'string',
				required: true,
				displayOptions: { show: showWhenUpdateById },
				default: '',
				description: 'UserVox lead ID returned when the lead was created',
			},
			{
				displayName: 'Reference ID',
				name: 'referenceId',
				type: 'string',
				required: true,
				displayOptions: { show: showWhenUpdateByRef },
				default: '',
				description: 'Your own lead identifier',
			},
			{
				displayName: 'Process Name or ID',
				name: 'processId',
				type: 'options',
				required: true,
				typeOptions: { loadOptionsMethod: 'getProcesses' },
				displayOptions: { show: showWhenUpdateByRef },
				default: '',
				description: 'Process of the lead. ,. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: showOnlyUpdate },
				options: [
					{
						displayName: 'Disposition',
						name: 'disposition',
						type: 'string',
						default: '',
						description: 'Disposition reason used with Target State',
					},
					{
						displayName: 'Metadata',
						name: 'metadata',
						type: 'json',
						default: '{}',
						description: 'Metadata fields to merge into the lead as a JSON object',
					},
					{
						displayName: 'Name',
						name: 'name',
						type: 'string',
						default: '',
						description: 'New full name for the lead',
					},
					{
						displayName: 'Only If Open',
						name: 'onlyIfOpen',
						type: 'boolean',
						default: false,
						description: 'Whether to fail with 409 LEAD_CLOSED if the lead is already closed',
					},
					{
						displayName: 'Target State',
						name: 'targetState',
						type: 'string',
						default: '',
						description: 'State to move the lead to, for example interested or lost',
					},
				],
			},
			// ---- Get ----
			{
				displayName: 'Look Up By',
				name: 'lookupBy',
				type: 'options',
				required: true,
				noDataExpression: true,
				displayOptions: { show: showOnlyGet },
				options: [
					{ name: 'Lead ID', value: 'leadId' },
					{ name: 'Reference ID', value: 'referenceId' },
				],
				default: 'leadId',
			},
			{
				displayName: 'Lead ID',
				name: 'leadId',
				type: 'string',
				required: true,
				displayOptions: { show: showWhenGetById },
				default: '',
				description: 'UserVox lead ID returned when the lead was created',
			},
			{
				displayName: 'Reference ID',
				name: 'referenceId',
				type: 'string',
				required: true,
				displayOptions: { show: showWhenGetByRef },
				default: '',
				description: 'Your own lead identifier',
			},
			{
				displayName: 'Process Name or ID',
				name: 'processId',
				type: 'options',
				required: true,
				typeOptions: { loadOptionsMethod: 'getProcesses' },
				displayOptions: { show: showWhenGetByRef },
				default: '',
				description: 'Process of the lead. ,. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: showOnlyGet },
				options: [
					{
						displayName: 'Masked',
						name: 'masked',
						type: 'boolean',
						default: false,
						description: 'Whether to mask the lead phone number, keeping only the last 4 digits',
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

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				if (resource !== 'lead') {
					throw new NodeOperationError(this.getNode(), `Unknown resource: ${resource}`, {
						itemIndex: i,
					});
				}

				let response: IDataObject;

				if (operation === 'create') {
					const projectId = await getProjectId(this);
					const processId = this.getNodeParameter('processId', i) as string;
					if (!processId) {
						throw new NodeOperationError(this.getNode(), 'Process is required', { itemIndex: i });
					}
					const name = this.getNodeParameter('name', i) as string;
					const phone = this.getNodeParameter('phone', i) as string;
					const additional = this.getNodeParameter('additionalFields', i, {}) as IDataObject;
					const email = (additional.email as string | undefined) || '';
					const referenceId = (additional.referenceId as string | undefined) || '';
					const metadata = parseJsonObject(this, additional.metadata ?? {}, 'Metadata');
					const init = additional.init === undefined ? true : Boolean(additional.init);
					const callNow = Boolean(additional.callNow);

					const lead: IDataObject = { projectId, processId, name, phone };
					if (email) lead.email = email;
					if (referenceId) lead.referenceId = referenceId;
					if (Object.keys(metadata).length > 0) lead.metadata = metadata;

					const body: IDataObject = { lead, init };
					if (callNow) body.callNow = true;
					response = await userVoxRequest(this, {
						method: 'POST',
						url: '/leads/initiate',
						body,
					});
				} else if (operation === 'update') {
					const lookupBy = this.getNodeParameter('lookupBy', i) as string;
					const additional = this.getNodeParameter('additionalFields', i, {}) as IDataObject;
					const metadata = parseJsonObject(this, additional.metadata ?? {}, 'Metadata');
					const name = (additional.name as string | undefined) || '';
					const targetState = (additional.targetState as string | undefined) || '';
					const disposition = (additional.disposition as string | undefined) || '';
					const onlyIfOpen = Boolean(additional.onlyIfOpen);

					const body: IDataObject = {};
					if (lookupBy === 'leadId') {
						const leadId = this.getNodeParameter('leadId', i) as string;
						if (!leadId) {
							throw new NodeOperationError(this.getNode(), 'Lead ID is required', { itemIndex: i });
						}
						body.leadId = leadId;
					} else {
						const referenceId = this.getNodeParameter('referenceId', i) as string;
						const processId = this.getNodeParameter('processId', i) as string;
						if (!referenceId || !processId) {
							throw new NodeOperationError(
								this.getNode(),
								'Reference ID and Process are required',
								{ itemIndex: i },
							);
						}
						body.referenceId = referenceId;
						body.processId = processId;
						body.projectId = await getProjectId(this);
					}
					if (Object.keys(metadata).length > 0) body.metadata = metadata;
					if (name) body.name = name;
					if (targetState) body.targetState = targetState;
					if (disposition) body.disposition = disposition;
					if (onlyIfOpen) body.onlyIfOpen = true;

					if (Object.keys(metadata).length === 0 && !name && !targetState && !disposition) {
						throw new NodeOperationError(
							this.getNode(),
							'Provide at least one field to update (Metadata, Name, Target State or Disposition)',
							{ itemIndex: i },
						);
					}

					response = await userVoxRequest(this, {
						method: 'POST',
						url: '/leads/update',
						body,
					});
				} else if (operation === 'get') {
					const lookupBy = this.getNodeParameter('lookupBy', i) as string;
					const additional = this.getNodeParameter('additionalFields', i, {}) as IDataObject;
					const masked = Boolean(additional.masked);

					const qs: IDataObject = {};
					if (lookupBy === 'leadId') {
						const leadId = this.getNodeParameter('leadId', i) as string;
						if (!leadId) {
							throw new NodeOperationError(this.getNode(), 'Lead ID is required', { itemIndex: i });
						}
						qs.leadId = leadId;
					} else {
						const referenceId = this.getNodeParameter('referenceId', i) as string;
						const processId = this.getNodeParameter('processId', i) as string;
						if (!referenceId || !processId) {
							throw new NodeOperationError(
								this.getNode(),
								'Reference ID and Process are required',
								{ itemIndex: i },
							);
						}
						qs.referenceId = referenceId;
						qs.processId = processId;
						qs.projectId = await getProjectId(this);
					}
					if (masked) qs.masked = true;

					response = await userVoxRequest(this, {
						method: 'GET',
						url: '/leads/get',
						qs,
					});
				} else {
					throw new NodeOperationError(this.getNode(), `Unknown operation: ${operation}`, {
						itemIndex: i,
					});
				}

				returnData.push({ json: response, pairedItem: { item: i } });
			} catch (error) {
				if (this.continueOnFail()) {
					const message = error instanceof Error ? error.message : String(error);
					returnData.push({ json: { error: message }, pairedItem: { item: i } });
					continue;
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
