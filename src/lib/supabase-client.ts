import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  'https://gjwsuwyiwsksgxdrmzrk.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdqd3N1d3lpd3Nrc2d4ZHJtenJrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg4OTI2MTMsImV4cCI6MjA4NDQ2ODYxM30.7mlIvu3ENe96m_VP815GJslB9s-bZzcTIoF-2CrXaY0'
);
