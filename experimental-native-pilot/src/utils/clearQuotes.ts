// Script para eliminar todas las quotes del sistema
import { quotesAPI } from '../services/apiService';

export const clearAllQuotes = async () => {
  try {
    // Primero obtener todas las quotes
    const result = await quotesAPI.getAll();
    
    if (result.success && result.data) {
      // Eliminar cada quote individualmente
      const deletePromises = result.data.map(quote => quotesAPI.delete(quote.id));
      await Promise.all(deletePromises);
      
      console.log(`✅ Deleted ${result.data.length} quotes from database`);
      
      // Limpiar localStorage también
      localStorage.removeItem('quotes');
      localStorage.removeItem('recentQuotes');
      
      return { success: true, deletedCount: result.data.length };
    }
    
    return { success: false, error: 'No quotes found' };
  } catch (error) {
    console.error('❌ Error clearing quotes:', error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    return { success: false, error: errorMessage };
  }
};