import { supabase } from '../lib/supabase'

export type PrivateFilePurpose =
  | 'profile_avatar'
  | 'vendor_logo'
  | 'vendor_cover'
  | 'product_image'
  | 'vendor_registration'
  | 'vendor_permit'
  | 'rider_identity'
  | 'rider_license'
  | 'vehicle_registration'
  | 'vehicle_insurance'
  | 'delivery_proof'
  | 'support_attachment'
  | 'refund_evidence'

export type StorageBucket =
  | 'avatars'
  | 'product-images'
  | 'vendor-assets'
  | 'vendor-documents'
  | 'rider-documents'
  | 'delivery-proofs'
  | 'refund-evidence'
  | 'support-attachments'

export interface UploadedFile {
  id: string
  application_id: string | null
  bucket_id: StorageBucket
  storage_path: string
  original_filename: string
  content_type: string
  file_size: number
  purpose: PrivateFilePurpose
  verification_status: string
  created_at: string
}

const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
const documentTypes = new Set([...imageTypes, 'application/pdf'])
const maxUploadBytes = 10 * 1024 * 1024
const buckets = new Set<string>([
  'avatars', 'product-images', 'vendor-assets', 'vendor-documents',
  'rider-documents', 'delivery-proofs', 'refund-evidence', 'support-attachments',
])
const purposes = new Set<string>([
  'profile_avatar', 'vendor_logo', 'vendor_cover', 'product_image',
  'vendor_registration', 'vendor_permit', 'rider_identity', 'rider_license',
  'vehicle_registration', 'vehicle_insurance', 'delivery_proof',
  'support_attachment', 'refund_evidence',
])

export function isUploadedFile(value: unknown): value is UploadedFile {
  if (!value || typeof value !== 'object') return false
  const file = value as Record<string, unknown>
  return typeof file.id === 'string'
    && (file.application_id === null || typeof file.application_id === 'string')
    && typeof file.bucket_id === 'string' && buckets.has(file.bucket_id)
    && typeof file.storage_path === 'string'
    && typeof file.original_filename === 'string'
    && typeof file.content_type === 'string'
    && typeof file.file_size === 'number'
    && typeof file.purpose === 'string' && purposes.has(file.purpose)
    && typeof file.verification_status === 'string'
    && typeof file.created_at === 'string'
}

function assertUploadAllowed(file: File, bucket: StorageBucket) {
  const allowedTypes = bucket === 'avatars' || bucket === 'product-images' || bucket === 'vendor-assets'
    ? imageTypes
    : documentTypes
  if (!allowedTypes.has(file.type)) {
    throw new Error('Choose a JPG, PNG, WebP image or PDF file appropriate for this upload.')
  }
  if (!file.size || file.size > maxUploadBytes || (bucket === 'avatars' && file.size > 5 * 1024 * 1024)) {
    throw new Error('The selected file is empty or exceeds the bucket size limit.')
  }
  if (file.name.length > 255) throw new Error('The filename is too long.')
}

function safeFilename(filename: string) {
  const clean = filename.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')
  return clean.slice(-180) || 'upload'
}

export async function uploadStoredFile(
  file: File,
  bucket: StorageBucket,
  purpose: PrivateFilePurpose,
  applicationId: string | null = null,
): Promise<UploadedFile> {
  if (!supabase) throw new Error('Supabase authentication and storage are not configured.')
  assertUploadAllowed(file, bucket)
  const { data: userResult, error: userError } = await supabase.auth.getUser()
  if (userError) throw userError
  if (!userResult.user) throw new Error('Sign in before uploading a file.')

  const storagePath = `${userResult.user.id}/${applicationId ?? 'profile'}/${crypto.randomUUID()}-${safeFilename(file.name)}`
  const { error: uploadError } = await supabase.storage.from(bucket).upload(storagePath, file, {
    contentType: file.type,
    upsert: false,
  })
  if (uploadError) throw uploadError

  const { data: metadata, error: metadataError } = await supabase.rpc('register_uploaded_file', {
    p_application_id: applicationId,
    p_bucket_id: bucket,
    p_storage_path: storagePath,
    p_original_filename: file.name,
    p_content_type: file.type,
    p_file_size: file.size,
    p_purpose: purpose,
  })
  if (metadataError) {
    const { error: cleanupError } = await supabase.storage.from(bucket).remove([storagePath])
    if (cleanupError) {
      throw new Error(`The file record could not be saved and the uploaded object could not be removed: ${cleanupError.message}`)
    }
    throw metadataError
  }
  if (!isUploadedFile(metadata)) {
    const { error: cleanupError } = await supabase.storage.from(bucket).remove([storagePath])
    if (cleanupError) throw new Error(`The file record was missing and cleanup failed: ${cleanupError.message}`)
    throw new Error('The backend did not return the saved file metadata.')
  }
  return metadata
}

export async function getStoredFileUrl(file: Pick<UploadedFile, 'bucket_id' | 'storage_path'>) {
  if (!supabase) throw new Error('Supabase storage is not configured.')
  if (file.bucket_id === 'avatars' || file.bucket_id === 'product-images' || file.bucket_id === 'vendor-assets') {
    return supabase.storage.from(file.bucket_id).getPublicUrl(file.storage_path).data.publicUrl
  }
  const { data, error } = await supabase.storage.from(file.bucket_id).createSignedUrl(file.storage_path, 300)
  if (error) throw error
  return data.signedUrl
}
