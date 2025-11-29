import { supabase } from "@/integrations/supabase/client";

export const deleteBulkJobs = async (jobIds: string[]) => {
  try {
    if (!jobIds || jobIds.length === 0) {
      return { success: true, deletedCount: 0 };
    }

    const now = new Date().toISOString();
    
    const { error } = await supabase
      .from('jobs')
      .update({ deleted_at: now })
      .in('id', jobIds);

    if (error) throw error;

    console.log(`Successfully soft deleted ${jobIds.length} jobs`);
    return { success: true, deletedCount: jobIds.length };
  } catch (error) {
    console.error('Error deleting jobs:', error);
    return { success: false, error };
  }
};
