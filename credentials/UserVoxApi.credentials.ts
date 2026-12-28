import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class UserVoxApi implements ICredentialType {
	name = 'userVoxApi';

	displayName = 'UserVox API';

	icon: Icon = { light: 'file:uservox.svg', dark: 'file:uservox.dark.svg' };

	documentationUrl = 'https://github.com/girnarai/n8n-nodes-uservox?tab=readme-ov-file#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description: 'Project API token from UserVox, sent as Authorization: Bearer <token>',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			required: true,
			default: 'https://crm.uservox.ai/api/v1',
			description: 'UserVox API base URL. Leave the default unless you use a dedicated host.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			method: 'GET',
			baseURL: '={{$credentials.baseUrl}}',
			url: '/project',
		},
	};
}
