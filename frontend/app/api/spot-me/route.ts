import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
  const backendUrl = process.env.BACKEND_URL;

  // If a real backend is configured, proxy the request
  if (backendUrl) {
    try {
      const formData = await request.formData();

      // Forward to Buffalo backend
      // Assuming the endpoint is /api/spot-me on the backend as well
      const response = await fetch(`${backendUrl}/api/spot-me`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Backend responded with ${response.status}`);
      }

      const data = await response.json();
      return NextResponse.json(data);
    } catch (error) {
      console.error('Proxy error:', error);
      return NextResponse.json(
        { error: 'Failed to connect to backend service' },
        { status: 502 }
      );
    }
  }

  // Fallback: Mock response data
  await new Promise((resolve) => setTimeout(resolve, 1500));

  const results = [
    {
      imageUrl: "https://picsum.photos/seed/spotme1/400/300",
      bbox: { x: 50, y: 50, w: 100, h: 100 },
      score: 0.86,
    },
    {
      imageUrl: "https://picsum.photos/seed/spotme2/400/300",
      bbox: { x: 150, y: 100, w: 80, h: 120 },
      score: 0.92,
    },
  ];

  return NextResponse.json(results);
}
