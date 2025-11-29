import { supabase } from "@/integrations/supabase/client";

export const deleteJobsExcept = async (keepJobId: string) => {
  try {
    // First, get all job IDs except the one we want to keep
    const { data: jobs, error: fetchError } = await supabase
      .from('jobs')
      .select('id')
      .neq('id', keepJobId)
      .is('deleted_at', null); // Only soft delete jobs that aren't already deleted

    if (fetchError) throw fetchError;

    if (!jobs || jobs.length === 0) {
      console.log('No jobs to delete');
      return { success: true, deletedCount: 0 };
    }

    // Soft delete jobs one by one
    let deletedCount = 0;
    const now = new Date().toISOString();
    
    for (const job of jobs) {
      const { error: deleteError } = await supabase
        .from('jobs')
        .update({ deleted_at: now })
        .eq('id', job.id);

      if (deleteError) {
        console.error(`Failed to delete job ${job.id}:`, deleteError);
      } else {
        deletedCount++;
      }
    }

    console.log(`Successfully soft deleted ${deletedCount} jobs`);
    return { success: true, deletedCount };
  } catch (error) {
    console.error('Error deleting jobs:', error);
    return { success: false, error };
  }
};
