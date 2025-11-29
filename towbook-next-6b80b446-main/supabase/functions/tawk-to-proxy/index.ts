import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const TAWK_TO_API_KEY = Deno.env.get('TAWK_TO_API_KEY');
const TAWK_API_URL = 'https://api.tawk.to/v1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { action, propertyId, conversationId, message } = await req.json();
    
    console.log('Tawk.to proxy request:', { action, propertyId, conversationId });

    // Create Basic Auth header (API key as username, empty password)
    const basicAuth = btoa(`${TAWK_TO_API_KEY}:`);
    
    let endpoint = '';
    let bodyData = null;

    switch (action) {
      case 'getConversations':
        // Get chats for a property
        endpoint = 'chats.get';
        bodyData = { propertyId };
        break;
      
      case 'getConversation':
        // Get specific conversation details
        endpoint = 'chats.getById';
        bodyData = { chatId: conversationId };
        break;
      
      case 'sendMessage':
        // Send a message to a conversation
        endpoint = 'chats.addMessage';
        bodyData = {
          chatId: conversationId,
          message: message
        };
        break;
      
      case 'markAsRead':
        // Mark conversation as read
        endpoint = 'chats.markAsRead';
        bodyData = { chatId: conversationId };
        break;
      
      case 'agentMe':
        // Validate API access / credentials
        endpoint = 'agent.me';
        bodyData = {};
        break;
      
      default:
        throw new Error('Invalid action');
    }

    const response = await fetch(`${TAWK_API_URL}/${endpoint}`, {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${basicAuth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(bodyData)
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Tawk.to API error:', response.status, errorText);
      throw new Error(`Tawk.to API error: ${response.status} ${errorText}`);
    }

    const data = await response.json();
    console.log('Tawk.to API response:', data);

    return new Response(JSON.stringify(data), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error in tawk-to-proxy function:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
